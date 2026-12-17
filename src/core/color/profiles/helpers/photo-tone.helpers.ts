/** The tone side of the photo match (ADR-0032): the luma histograms of the preview and the RAW, paired by rank. */

import type { PhotoMatch } from "@/core/entities/edit-settings"
import { CLIP_HIGH, CLIP_LOW, QUANTILES, RANK_WINDOW, RONA_COLOR } from "@/core/color/profiles/constants"
import { cameraProfileFor, finishPv2 } from "./camera-profile.helpers"
import type { ToneTargets } from "@/core/color/profiles/types"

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
  const profile = cameraProfileFor(RONA_COLOR.id, match)
  let sum = 0
  for (let i = 0; i < tone.work.length; i++) {
    const o = finishPv2(tone.work[i], profile, 1)
    sum += Math.abs(luma(o[0] * 255, o[1] * 255, o[2] * 255) - tone.luma[i])
  }
  return sum / Math.max(1, tone.work.length)
}
