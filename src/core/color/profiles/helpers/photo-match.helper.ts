/**
 * Photo match (ADR-0032): fits the default camera profile's curve, saturation and two hue sectors to the colour of the
 * photo's own camera preview (the embedded JPEG), so the real RAW decode keeps the look the user has been seeing instead
 * of jumping to the bundled profile. The tone curve is taken from the preview's luma histogram (where a pixel sits does
 * not matter, so a few pixels of misregistration and the camera's local contrast cannot sway it); colour and hue are
 * judged on coarse blocks. A preview the camera rendered in black and white is recognised as such. React-free; the fit
 * hands the main thread back as it goes.
 */

import type { LinearImage } from "@/core/color/types/raw-color.types"
import type { PhotoMatch } from "@/shared/entities/edit-settings"
import { readPhotoMatch } from "@/shared/entities/edit-settings"
import { LUMEN_COLOR } from "@/core/color/profiles/constants/camera-profiles.constant"
import { cameraProfileFor, finishPv2 } from "@/core/color/profiles/helpers/camera-profile.helper"
import { buildHalfToFloatTable } from "@/core/color/helpers/raw-transfer.helper"
import { cameraToWorking } from "@/core/color/helpers/raw-color.helper"
import { deltaE2000, srgbToLab } from "@/core/color/helpers/delta-e.helper"
import { createSlicer } from "@/core/helpers/yield.helper"

/** Blocks across and down. */
const GRID_X = 64
const GRID_Y = 36
/** The JPEG is sampled this many times finer than the grid, then averaged per block in linear light. */
const SUBSAMPLE = 4
/** The fit must beat the bundled profile by at least this share of its error on held-out blocks, else it is dropped. */
const MIN_GAIN = 0.08
/** Below this mean ΔE2000 the bundled profile already matches the preview: nothing to gain, nothing is changed. */
const MIN_ERROR = 0.75
/** Preview and photo must have the same shape within this share, else the preview shows another framing. */
const MAX_ASPECT_DRIFT = 0.015
/** The finer grid the luma histograms are taken on. */
const HIST_X = 128
const HIST_Y = 72
/** Histogram quantiles compared, 2 % to 98 %: the extreme tails are where the JPEG clipped. */
const QUANTILES = Array.from({ length: 49 }, (_, i) => 0.02 + i * 0.02)
/** Share of the samples, either side of a quantile, averaged into its representative colour. */
const RANK_WINDOW = 0.005
/** A preview quantile at or beyond these (0-255 luma) is clipped and says nothing about the curve. */
const CLIP_LOW = 2
const CLIP_HIGH = 253
/** The histogram's tone is kept unless a block-fitted tone beats it on held-out blocks by more than this share. */
const TONE_PREFERENCE = 0.05
/** Mean Lab chroma below which the preview is black and white, and above which the RAW clearly is not. */
const MONO_PREVIEW_CHROMA = 2
const MONO_RAW_CHROMA = 8

type Lab = [number, number, number]

/**
 * Block-averages a linear image in the working space (linear Rec.2020, baseline exposure applied).
 * @param img - The linear image.
 * @param gx - Blocks across.
 * @param gy - Blocks down.
 * @returns Red, green, blue per block, row by row.
 */
export function blockWork(img: LinearImage, gx = GRID_X, gy = GRID_Y): Float64Array {
  const half = buildHalfToFloatTable()
  const m = cameraToWorking(img.color)
  const gain = 2 ** img.color.baselineExposure
  const sum = new Float64Array(gx * gy * 3)
  const n = new Float64Array(gx * gy)
  for (let y = 0; y < img.height; y++) {
    const by = Math.min(gy - 1, Math.floor((y * gy) / img.height))
    for (let x = 0; x < img.width; x++) {
      const b = by * gx + Math.min(gx - 1, Math.floor((x * gx) / img.width))
      const i = (y * img.width + x) * 4
      const r = half[img.data[i]] * gain
      const g = half[img.data[i + 1]] * gain
      const bl = half[img.data[i + 2]] * gain
      sum[b * 3] += m[0] * r + m[1] * g + m[2] * bl
      sum[b * 3 + 1] += m[3] * r + m[4] * g + m[5] * bl
      sum[b * 3 + 2] += m[6] * r + m[7] * g + m[8] * bl
      n[b]++
    }
  }
  for (let b = 0; b < n.length; b++) for (let c = 0; c < 3; c++) sum[b * 3 + c] /= n[b] || 1
  return sum
}

/**
 * Block-averages an sRGB image in linear light and re-encodes the mean (the same averaging the working-space blocks get).
 * @param rgba - RGBA8 pixels, `gx * sub` wide and `gy * sub` high.
 * @param gx - Blocks across.
 * @param gy - Blocks down.
 * @param sub - Pixels per block side.
 * @returns sRGB 0-255 per block, row by row.
 */
export function blockSrgb(rgba: ArrayLike<number>, gx = GRID_X, gy = GRID_Y, sub = SUBSAMPLE): Float64Array {
  const w = gx * sub
  const h = gy * sub
  /**
   * An sRGB byte as linear light.
   * @param v - 0-255.
   * @returns Linear 0-1.
   */
  const lin = (v: number): number => {
    const c = v / 255
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4
  }
  /**
   * Linear light as an sRGB value.
   * @param c - Linear 0-1.
   * @returns 0-255.
   */
  const enc = (c: number): number => 255 * (c <= 0.0031308 ? 12.92 * c : 1.055 * c ** (1 / 2.4) - 0.055)
  const sum = new Float64Array(gx * gy * 3)
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const b = Math.floor(y / sub) * gx + Math.floor(x / sub)
      const i = (y * w + x) * 4
      for (let c = 0; c < 3; c++) sum[b * 3 + c] += lin(rgba[i + c])
    }
  const per = sub * sub
  for (let k = 0; k < sum.length; k++) sum[k] = enc(sum[k] / per)
  return sum
}

/** The parameters the fit moves: curve (3), saturation, then two sectors of (centre, width, shift, saturation). */
type Params = number[]

/**
 * Keeps parameters in the ranges `readPhotoMatch` accepts.
 * @param v - The raw parameters.
 * @param sectors - How many sectors are in use (0 or 2).
 * @returns The clamped parameters.
 */
function clampParams(v: Params, sectors: number): Params {
  /**
   * Limits a value to a range.
   * @param x - The value.
   * @param lo - Lower bound.
   * @param hi - Upper bound.
   * @returns The limited value.
   */
  const c = (x: number, lo: number, hi: number): number => Math.min(hi, Math.max(lo, x))
  const out = [c(v[0], 0.6, 3), c(v[1], 0.2, 1.5), c(v[2], 0.9, 2), c(v[3], 0.4, 1.8)]
  for (let s = 0; s < sectors; s++)
    out.push(
      ((v[4 + s * 4] % 360) + 360) % 360,
      c(v[5 + s * 4], 15, 90),
      c(v[6 + s * 4], -40, 40),
      c(v[7 + s * 4], 0.4, 1.8)
    )
  return out
}

/**
 * Parameters as a match.
 * @param v - The parameters.
 * @returns The match.
 */
function toMatch(v: Params): PhotoMatch {
  const sectors: PhotoMatch["sectors"] = []
  for (let i = 4; i + 3 < v.length; i += 4)
    sectors.push({ center: v[i], width: v[i + 1], hueShift: v[i + 2], saturation: v[i + 3] })
  return { curve: { contrast: v[0], pivot: v[1], white: v[2] }, saturation: v[3], sectors }
}

/**
 * Mean ΔE2000 between the profile's rendering of some blocks and the preview's colour there.
 * @param ids - The blocks.
 * @param work - Working-space colour per block.
 * @param target - Preview colour per block, in Lab.
 * @param match - The profile refinement, or undefined for the bundled profile.
 * @returns The mean error.
 */
function meanError(ids: number[], work: Float64Array, target: Lab[], match: PhotoMatch | undefined): number {
  const profile = cameraProfileFor(LUMEN_COLOR.id, match)
  let sum = 0
  for (const k of ids) {
    const o = finishPv2([work[k * 3], work[k * 3 + 1], work[k * 3 + 2]], profile, 1)
    sum += deltaE2000(srgbToLab(o[0] * 255, o[1] * 255, o[2] * 255), target[k])
  }
  return sum / Math.max(1, ids.length)
}

/**
 * Nelder–Mead minimisation that yields to the event loop as it goes.
 * @param f - The objective.
 * @param x0 - The start.
 * @param step - The initial step per parameter.
 * @param iterations - How many iterations to run.
 * @param tick - Hands the main thread back when it has been held a while.
 * @returns The best point found.
 */
async function minimise(
  f: (x: Params) => number,
  x0: Params,
  step: number[],
  iterations: number,
  tick: () => Promise<void>
): Promise<Params> {
  const n = x0.length
  let sim: Params[] = [x0, ...x0.map((_, i) => x0.map((v, j) => (j === i ? v + step[i] : v)))]
  let fs = sim.map(f)
  for (let it = 0; it < iterations; it++) {
    const order = fs.map((_, i) => i).sort((a, b) => fs[a] - fs[b])
    sim = order.map(i => sim[i])
    fs = order.map(i => fs[i])
    const centre = sim[0].map((_, j) => sim.slice(0, n).reduce((a, s) => a + s[j], 0) / n)
    /**
     * A point on the line from the centre through the worst vertex.
     * @param t - Distance along it (negative = mirrored through the centre).
     * @returns The point.
     */
    const along = (t: number): Params => centre.map((v, j) => v + t * (sim[n][j] - v))
    const xr = along(-1)
    const fr = f(xr)
    if (fr < fs[0]) {
      const xe = along(-2)
      const fe = f(xe)
      sim[n] = fe < fr ? xe : xr
      fs[n] = Math.min(fe, fr)
    } else if (fr < fs[n - 1]) {
      sim[n] = xr
      fs[n] = fr
    } else {
      const xc = along(fr < fs[n] ? -0.5 : 0.5)
      const fc = f(xc)
      if (fc < Math.min(fr, fs[n])) {
        sim[n] = xc
        fs[n] = fc
      } else {
        for (let i = 1; i <= n; i++) {
          sim[i] = sim[0].map((v, j) => v + 0.5 * (sim[i][j] - v))
          fs[i] = f(sim[i])
        }
      }
    }
    await tick()
  }
  return sim[fs.indexOf(Math.min(...fs))]
}

/**
 * Rec.709 luma of an sRGB colour, the same weights the Develop histogram uses.
 * @param r - Red, 0-255.
 * @param g - Green, 0-255.
 * @param b - Blue, 0-255.
 * @returns Luma, 0-255.
 */
function luma(r: number, g: number, b: number): number {
  return 0.2126 * r + 0.7152 * g + 0.0722 * b
}

/** The preview's luma histogram as quantiles, each paired with the RAW colour found at the same rank. */
export interface ToneTargets {
  /** Working-space colour at each kept quantile (the RAW samples of that brightness rank, averaged). */
  work: Array<[number, number, number]>
  /** The preview's luma at each kept quantile, 0-255. */
  luma: number[]
}

/**
 * Pairs the preview's luma histogram with the RAW by rank: the n-th brightest RAW samples should become as bright as the
 * n-th brightest preview pixels. Quantiles where the preview clipped are left out, so its clipped highlights and crushed
 * shadows do not pull the curve. Where a pixel sits is never used.
 * @param work - Working-space colour per sample (`blockWork`).
 * @param targetSrgb - The preview's sRGB colour per sample (`blockSrgb`); its sample count may differ.
 * @returns The paired quantiles.
 */
export function toneTargets(work: Float64Array, targetSrgb: Float64Array): ToneTargets {
  const nt = targetSrgb.length / 3
  const tl = Float64Array.from({ length: nt }, (_, k) =>
    luma(targetSrgb[k * 3], targetSrgb[k * 3 + 1], targetSrgb[k * 3 + 2])
  ).sort()
  const nw = work.length / 3
  // Working-space luminance (Rec.2020 Y): the tone curve keeps it in order, so ranks carry over to the rendering.
  const y = Float64Array.from(
    { length: nw },
    (_, k) => 0.2627 * work[k * 3] + 0.678 * work[k * 3 + 1] + 0.0593 * work[k * 3 + 2]
  )
  const order = Array.from({ length: nw }, (_, k) => k).sort((p, q) => y[p] - y[q])
  const out: ToneTargets = { work: [], luma: [] }
  const half = Math.max(0, Math.round(RANK_WINDOW * nw))
  for (const q of QUANTILES) {
    const target = tl[Math.round(q * (nt - 1))]
    if (target <= CLIP_LOW || target >= CLIP_HIGH) continue
    const centre = Math.round(q * (nw - 1))
    const from = Math.max(0, centre - half)
    const to = Math.min(nw - 1, centre + half)
    const rgb: [number, number, number] = [0, 0, 0]
    for (let i = from; i <= to; i++) for (let c = 0; c < 3; c++) rgb[c] += work[order[i] * 3 + c]
    for (let c = 0; c < 3; c++) rgb[c] /= to - from + 1
    out.work.push(rgb)
    out.luma.push(target)
  }
  return out
}

/**
 * Mean luma difference (0-255) between the profile's rendering and the preview, quantile by quantile.
 * @param tone - The paired quantiles.
 * @param match - The profile refinement, or undefined for the bundled profile.
 * @returns The mean difference.
 */
export function histogramDistance(tone: ToneTargets, match: PhotoMatch | undefined): number {
  const profile = cameraProfileFor(LUMEN_COLOR.id, match)
  let sum = 0
  for (let i = 0; i < tone.work.length; i++) {
    const o = finishPv2(tone.work[i], profile, 1)
    sum += Math.abs(luma(o[0] * 255, o[1] * 255, o[2] * 255) - tone.luma[i])
  }
  return sum / Math.max(1, tone.work.length)
}

/**
 * Fits the profile's tone curve (contrast, pivot, white) to the preview's histogram, the bundled saturation kept.
 * @param tone - The paired quantiles.
 * @param tick - Hands the main thread back.
 * @returns The curve parameters.
 */
async function fitTone(tone: ToneTargets, tick: () => Promise<void>): Promise<Params> {
  const c = LUMEN_COLOR.curve!
  const sat = LUMEN_COLOR.saturation
  const best = await minimise(
    v => histogramDistance(tone, toMatch(clampParams([...v, sat], 0))),
    [c.contrast, c.pivot, c.white],
    [0.15, 0.08, 0.05],
    150,
    tick
  )
  return clampParams([...best, sat], 0).slice(0, 3)
}

/**
 * Mean Lab chroma of the blocks that are neither near black nor near white (where every colour reads grey).
 * @param labs - Lab per block.
 * @returns The mean chroma, or 0 when no block is mid-tone.
 */
function midChroma(labs: Lab[]): number {
  let sum = 0
  let n = 0
  for (const [l, a, b] of labs) {
    if (l < 8 || l > 92) continue
    sum += Math.hypot(a, b)
    n++
  }
  return n > 0 ? sum / n : 0
}

/** What a fit found. */
export interface PhotoMatchResult {
  /** The refinement of the default profile; null for a black-and-white preview whose tone the bundled curve already has. */
  match: PhotoMatch | null
  /** The camera rendered the preview in black and white: the RAW should follow. */
  monochrome: boolean
  /** Mean ΔE2000 to the preview on held-out blocks: with the bundled profile, and with the match. */
  before: number
  after: number
  /** Mean luma-quantile difference (0-255) to the preview: with the bundled profile, and with the match. */
  histogramBefore: number
  histogramAfter: number
}

/**
 * Fits the default profile to the preview. The tone curve comes from the luma histogram; saturation and two hue
 * sectors from the blocks. Half the blocks (even columns) train the colour fit; the other half judge it, so a fit
 * that only memorised its own blocks is rejected. Two fits that also move the curve by blocks compete; the
 * histogram's curve is kept unless one of them is clearly better on the held-out blocks.
 * @param work - Working-space colour per block (`blockWork`, the 64 × 36 grid).
 * @param targetSrgb - The preview's sRGB colour per block (`blockSrgb`, the same grid).
 * @param tone - The histogram pairing (`toneTargets`); taken from the blocks when absent.
 * @returns The match and its errors, or null when it does not beat the bundled profile enough.
 */
export async function fitPhotoMatch(
  work: Float64Array,
  targetSrgb: Float64Array,
  tone: ToneTargets = toneTargets(work, targetSrgb)
): Promise<PhotoMatchResult | null> {
  const target: Lab[] = []
  for (let k = 0; k < GRID_X * GRID_Y; k++)
    target.push(srgbToLab(targetSrgb[k * 3], targetSrgb[k * 3 + 1], targetSrgb[k * 3 + 2]))
  const train: number[] = []
  const hold: number[] = []
  for (let k = 0; k < GRID_X * GRID_Y; k++) ((k % GRID_X) % 2 ? hold : train).push(k)
  const tick = createSlicer()
  const before = meanError(hold, work, target, undefined)
  const histogramBefore = histogramDistance(tone, undefined)

  // The camera rendered this photo in black and white (a Monochrome picture style), while the RAW holds colour.
  const bundled = cameraProfileFor(LUMEN_COLOR.id)
  const rawLabs = Array.from({ length: GRID_X * GRID_Y }, (_, k) => {
    const o = finishPv2([work[k * 3], work[k * 3 + 1], work[k * 3 + 2]], bundled, 1)
    return srgbToLab(o[0] * 255, o[1] * 255, o[2] * 255)
  })
  if (midChroma(target) < MONO_PREVIEW_CHROMA && midChroma(rawLabs) > MONO_RAW_CHROMA) {
    const match = readPhotoMatch(toMatch(clampParams([...(await fitTone(tone, tick)), LUMEN_COLOR.saturation], 0)))
    const histogramAfter = match ? histogramDistance(tone, match) : histogramBefore
    const helps = match !== undefined && histogramAfter <= histogramBefore * (1 - MIN_GAIN)
    return {
      match: helps ? match : null,
      monochrome: true,
      before,
      after: helps ? meanError(hold, work, target, match) : before,
      histogramBefore,
      histogramAfter: helps ? histogramAfter : histogramBefore
    }
  }
  if (before < MIN_ERROR) return null

  // Tone from the histogram, held fixed while saturation and the sectors are fitted on the blocks.
  const curve = await fitTone(tone, tick)
  const sat0 = LUMEN_COLOR.saturation
  const h = clampParams(
    [
      ...curve,
      ...(await minimise(
        v => meanError(train, work, target, toMatch(clampParams([...curve, ...v], 2))),
        [sat0, 120, 40, 0, 1, 240, 40, 0, 1],
        [0.05, 30, 10, 6, 0.1, 30, 10, 6, 0.1],
        200,
        tick
      ))
    ],
    2
  )
  // The block fits, started from the histogram's curve: the curve may move too.
  const a = clampParams(
    await minimise(
      v => meanError(train, work, target, toMatch(clampParams(v, 0))),
      [...curve, sat0],
      [0.15, 0.08, 0.05, 0.08],
      120,
      tick
    ),
    0
  )
  const b = clampParams(
    await minimise(
      v => meanError(train, work, target, toMatch(clampParams(v, 2))),
      [...a, 120, 40, 0, 1, 240, 40, 0, 1],
      [0.1, 0.05, 0.03, 0.05, 30, 10, 6, 0.1, 30, 10, 6, 0.1],
      300,
      tick
    ),
    2
  )
  // A fit whose tone strays from the preview's histogram has learnt the blocks, not the photo (they did not line up).
  const scored = [h, a, b].flatMap((params, i) => {
    const match = readPhotoMatch(toMatch(params))
    if (!match) return []
    const histogramAfter = histogramDistance(tone, match)
    if (histogramAfter > histogramBefore) return []
    return [{ match, after: meanError(hold, work, target, match), histogramAfter, histogramTone: i === 0 }]
  })
  if (scored.length === 0) return null
  const lowest = Math.min(...scored.map(s => s.after))
  const fromHistogram = scored.find(s => s.histogramTone)
  const chosen =
    fromHistogram && fromHistogram.after <= lowest * (1 + TONE_PREFERENCE)
      ? fromHistogram
      : scored.find(s => s.after === lowest)!
  if (chosen.after > before * (1 - MIN_GAIN)) return null
  return {
    match: chosen.match,
    monochrome: false,
    before,
    after: chosen.after,
    histogramBefore,
    histogramAfter: chosen.histogramAfter
  }
}

/**
 * Draws a bitmap to a small canvas and reads its pixels back.
 * @param preview - The bitmap.
 * @param w - Width.
 * @param h - Height.
 * @returns RGBA8 pixels, or null without a 2D context.
 */
function sample(preview: ImageBitmap, w: number, h: number): Uint8ClampedArray | null {
  const canvas = new OffscreenCanvas(w, h)
  const ctx = canvas.getContext("2d", { alpha: false, willReadFrequently: true })
  if (!ctx) return null
  ctx.imageSmoothingQuality = "high"
  ctx.drawImage(preview, 0, 0, w, h)
  return ctx.getImageData(0, 0, w, h).data
}

/**
 * Matches a RAW's default profile to its camera preview.
 * @param linear - The decoded linear image.
 * @param preview - The camera's preview (the embedded JPEG import stored).
 * @returns The match, or null when the preview does not fit the photo or the fit does not help.
 */
export async function matchPhotoLook(linear: LinearImage, preview: ImageBitmap): Promise<PhotoMatchResult | null> {
  const drift = preview.width / preview.height / (linear.width / linear.height)
  if (Math.abs(drift - 1) > MAX_ASPECT_DRIFT) return null
  const blocks = sample(preview, GRID_X * SUBSAMPLE, GRID_Y * SUBSAMPLE)
  const fine = sample(preview, HIST_X, HIST_Y)
  if (!blocks || !fine) return null
  const tone = toneTargets(blockWork(linear, HIST_X, HIST_Y), blockSrgb(fine, HIST_X, HIST_Y, 1))
  return fitPhotoMatch(blockWork(linear), blockSrgb(blocks), tone)
}
