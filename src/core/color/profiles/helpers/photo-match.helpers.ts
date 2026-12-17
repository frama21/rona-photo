/**
 * Photo match (ADR-0032): fits the default camera profile's curve, saturation and two hue sectors to the colour of the
 * photo's own camera preview (the embedded JPEG), so the real RAW decode keeps the look the user has been seeing instead
 * of jumping to the bundled profile. The tone curve is taken from the preview's luma histogram (where a pixel sits does
 * not matter, so a few pixels of misregistration and the camera's local contrast cannot sway it); colour and hue are
 * judged on coarse blocks. A preview the camera rendered in black and white is recognised as such. React-free; the fit
 * hands the main thread back as it goes.
 */

import type { LinearImage } from "@/core/color/types"
import { readPhotoMatch } from "@/core/entities/edit-settings"
import {
  GRID_X,
  GRID_Y,
  HIST_X,
  HIST_Y,
  MAX_ASPECT_DRIFT,
  MIN_ERROR,
  MIN_GAIN,
  MONO_PREVIEW_CHROMA,
  MONO_RAW_CHROMA,
  RONA_COLOR,
  SUBSAMPLE,
  TONE_PREFERENCE
} from "@/core/color/profiles/constants"
import { cameraProfileFor, finishPv2 } from "./camera-profile.helpers"
import { clampParams, meanError, minimise, toMatch } from "./photo-fit.helpers"
import { histogramDistance, toneTargets } from "./photo-tone.helpers"
import { buildHalfToFloatTable, cameraToWorking, srgbToLab } from "@/core/color/helpers"
import { createSlicer } from "@/core/helpers"
import type {
  FitCandidate,
  FitInputs,
  Lab,
  Params,
  PhotoMatchResult,
  ToneTargets
} from "@/core/color/profiles/types"

/**
 * Block-averages a linear image in the working space (linear Rec.2020, baseline exposure applied).
 * @param img - The linear image.
 * @param gx - Blocks across.
 * @param gy - Blocks down.
 * @returns Red, green, blue per block, row by row.
 */
function blockWork(img: LinearImage, gx = GRID_X, gy = GRID_Y): Float64Array {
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
function blockSrgb(rgba: ArrayLike<number>, gx = GRID_X, gy = GRID_Y, sub = SUBSAMPLE): Float64Array {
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

/**
 * Fits the profile's tone curve (contrast, pivot, white) to the preview's histogram, the bundled saturation kept.
 * @param tone - The paired quantiles.
 * @param tick - Hands the main thread back.
 * @returns The curve parameters.
 */
async function fitTone(tone: ToneTargets, tick: () => Promise<void>): Promise<Params> {
  const c = RONA_COLOR.curve!
  const sat = RONA_COLOR.saturation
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

/**
 * The preview's colour per block, in Lab.
 * @param targetSrgb - The preview's sRGB colour per block.
 * @returns Lab per block.
 */
function targetLabs(targetSrgb: Float64Array): Lab[] {
  const target: Lab[] = []
  for (let k = 0; k < GRID_X * GRID_Y; k++)
    target.push(srgbToLab(targetSrgb[k * 3], targetSrgb[k * 3 + 1], targetSrgb[k * 3 + 2]))
  return target
}

/**
 * Whether the camera rendered this photo in black and white (a Monochrome picture style) while the RAW holds colour.
 * @param work - Working-space colour per block.
 * @param target - The preview's colour per block, in Lab.
 * @returns True for a black-and-white preview of a colour RAW.
 */
function isMonochromePreview(work: Float64Array, target: Lab[]): boolean {
  const bundled = cameraProfileFor(RONA_COLOR.id)
  const rawLabs = Array.from({ length: GRID_X * GRID_Y }, (_, k) => {
    const o = finishPv2([work[k * 3], work[k * 3 + 1], work[k * 3 + 2]], bundled, 1)
    return srgbToLab(o[0] * 255, o[1] * 255, o[2] * 255)
  })
  return midChroma(target) < MONO_PREVIEW_CHROMA && midChroma(rawLabs) > MONO_RAW_CHROMA
}

/**
 * Fits the tone curve of a black-and-white preview; the colour stays the bundled profile's.
 * @param fit - The blocks and the errors to beat.
 * @returns The result, its match null when the histogram does not improve enough.
 */
async function fitMonochrome(fit: FitInputs): Promise<PhotoMatchResult> {
  const { work, target, tone, hold, before, histogramBefore } = fit
  const curve = await fitTone(tone, fit.tick)
  const match = readPhotoMatch(toMatch(clampParams([...curve, RONA_COLOR.saturation], 0)))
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

/**
 * The three colour fits: the histogram's curve with saturation and sectors fitted on the blocks, and two fits that
 * start from it and may move the curve too.
 * @param fit - The blocks and the errors to beat.
 * @returns The three parameter sets, histogram-toned first.
 */
async function fitColourParams(fit: FitInputs): Promise<[Params, Params, Params]> {
  const { work, target, train, tone, tick } = fit
  // Tone from the histogram, held fixed while saturation and the sectors are fitted on the blocks.
  const curve = await fitTone(tone, tick)
  const sat0 = RONA_COLOR.saturation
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
  return [h, a, b]
}

/**
 * Scores the candidates on the held-out blocks. A fit whose tone strays from the preview's histogram has learnt the
 * blocks, not the photo (they did not line up), so it is left out.
 * @param fit - The blocks and the errors to beat.
 * @param candidates - The parameter sets, histogram-toned first.
 * @returns The usable candidates.
 */
function scoreCandidates(fit: FitInputs, candidates: Params[]): FitCandidate[] {
  const { work, target, tone, hold, histogramBefore } = fit
  return candidates.flatMap((params, i) => {
    const match = readPhotoMatch(toMatch(params))
    if (!match) return []
    const histogramAfter = histogramDistance(tone, match)
    if (histogramAfter > histogramBefore) return []
    return [{ match, after: meanError(hold, work, target, match), histogramAfter, histogramTone: i === 0 }]
  })
}

/**
 * The histogram's tone curve is kept unless another candidate is clearly better on the held-out blocks.
 * @param scored - The usable candidates (at least one).
 * @returns The candidate to use.
 */
function pickCandidate(scored: FitCandidate[]): FitCandidate {
  const lowest = Math.min(...scored.map(s => s.after))
  const fromHistogram = scored.find(s => s.histogramTone)
  return fromHistogram && fromHistogram.after <= lowest * (1 + TONE_PREFERENCE)
    ? fromHistogram
    : scored.find(s => s.after === lowest)!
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
  const target = targetLabs(targetSrgb)
  const train: number[] = []
  const hold: number[] = []
  for (let k = 0; k < GRID_X * GRID_Y; k++) ((k % GRID_X) % 2 ? hold : train).push(k)
  const fit: FitInputs = {
    work,
    target,
    tone,
    train,
    hold,
    before: meanError(hold, work, target, undefined),
    histogramBefore: histogramDistance(tone, undefined),
    tick: createSlicer()
  }
  if (isMonochromePreview(work, target)) return fitMonochrome(fit)
  if (fit.before < MIN_ERROR) return null
  const scored = scoreCandidates(fit, await fitColourParams(fit))
  if (scored.length === 0) return null
  const chosen = pickCandidate(scored)
  if (chosen.after > fit.before * (1 - MIN_GAIN)) return null
  return {
    match: chosen.match,
    monochrome: false,
    before: fit.before,
    after: chosen.after,
    histogramBefore: fit.histogramBefore,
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
