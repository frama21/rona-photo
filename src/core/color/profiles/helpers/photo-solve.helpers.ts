/**
 * The fit of the photo match (ADR-0032): from blocks to the default profile's curve, saturation and two hue sectors.
 * Worker-safe.
 */

import { readPhotoMatch } from "@/core/entities/edit-settings"
import { srgbToLab } from "@/core/color/helpers"
import {
  GRID_X,
  GRID_Y,
  MIN_ERROR,
  MIN_GAIN,
  MONO_PREVIEW_CHROMA,
  MONO_RAW_CHROMA,
  RONA_COLOR,
  TONE_PREFERENCE
} from "@/core/color/profiles/constants"
import type {
  FitCandidate,
  FitInputs,
  Lab,
  Params,
  PhotoMatchResult,
  ToneTargets
} from "@/core/color/profiles/types"
import { createSlicer } from "@/core/helpers"
import { cameraProfileFor, finishPv2 } from "./camera-profile.helpers"
import { createBlockError } from "./photo-error.helpers"
import { clampParams, minimise, toMatch } from "./photo-fit.helpers"
import { histogramDistance, toneTargets } from "./photo-tone.helpers"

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
  const { tone, holdError, before, histogramBefore } = fit
  const curve = await fitTone(tone, fit.tick)
  const match = readPhotoMatch(toMatch(clampParams([...curve, RONA_COLOR.saturation], 0)))
  const histogramAfter = match ? histogramDistance(tone, match) : histogramBefore
  const helps = match !== undefined && histogramAfter <= histogramBefore * (1 - MIN_GAIN)
  return {
    match: helps ? match : null,
    monochrome: true,
    before,
    after: helps ? holdError(match) : before,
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
  const { trainError, tone, tick } = fit
  // Tone from the histogram, held fixed while saturation and the sectors are fitted on the blocks.
  const curve = await fitTone(tone, tick)
  const sat0 = RONA_COLOR.saturation
  const h = clampParams(
    [
      ...curve,
      ...(await minimise(
        v => trainError(toMatch(clampParams([...curve, ...v], 2))),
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
      v => trainError(toMatch(clampParams(v, 0))),
      [...curve, sat0],
      [0.15, 0.08, 0.05, 0.08],
      120,
      tick
    ),
    0
  )
  const b = clampParams(
    await minimise(
      v => trainError(toMatch(clampParams(v, 2))),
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
  const { tone, holdError, histogramBefore } = fit
  return candidates.flatMap((params, i) => {
    const match = readPhotoMatch(toMatch(params))
    if (!match) return []
    const histogramAfter = histogramDistance(tone, match)
    if (histogramAfter > histogramBefore) return []
    return [{ match, after: holdError(match), histogramAfter, histogramTone: i === 0 }]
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
 * @param tick - Hands the thread back during the fit.
 * @returns The match and its errors, or null when it does not beat the bundled profile enough.
 */
export async function fitPhotoMatch(
  work: Float64Array,
  targetSrgb: Float64Array,
  tone: ToneTargets = toneTargets(work, targetSrgb),
  tick: () => Promise<void> = createSlicer()
): Promise<PhotoMatchResult | null> {
  const target = targetLabs(targetSrgb)
  const train: number[] = []
  const hold: number[] = []
  for (let k = 0; k < GRID_X * GRID_Y; k++) ((k % GRID_X) % 2 ? hold : train).push(k)
  const holdError = createBlockError(hold, work, target)
  const fit: FitInputs = {
    tone,
    trainError: createBlockError(train, work, target),
    holdError,
    before: holdError(undefined),
    histogramBefore: histogramDistance(tone, undefined),
    tick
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
