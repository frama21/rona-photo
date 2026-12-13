/**
 * PV2 tone sliders in linear light (ADR-0024), mirrored by `pv2Tone` in the ADJUST shaders: one exposure gain per
 * pixel from its luminance, so hue and saturation ratios are kept and every slider at 0 is an exact identity.
 */

import type { Pv2Tone } from "@/core/color/types/pv2-tone.types"
import {
  PV2_BLACKS,
  PV2_CONTRAST,
  PV2_HIGHLIGHTS,
  PV2_MID_GREY,
  PV2_SHADOWS,
  PV2_WHITES,
  REC2020_LUMA
} from "@/core/color/constants/pv2-tone.constants"

/**
 * GLSL-style smoothstep.
 * @param e0 - Lower edge.
 * @param e1 - Upper edge.
 * @param v - The value.
 * @returns 0-1.
 */
function smoothstep(e0: number, e1: number, v: number): number {
  const t = Math.min(Math.max((v - e0) / (e1 - e0), 0), 1)
  return t * t * (3 - 2 * t)
}

/**
 * The exposure change, in EV, the tone sliders give a pixel of this luminance.
 * @param luma - Linear Rec.2020 luminance (baseline and exposure applied).
 * @param t - The tone sliders (-1..1).
 * @returns The gain in EV (0 when every slider is 0 or the pixel is black).
 */
export function pv2ToneEv(luma: number, t: Pv2Tone): number {
  if (!(luma > 0)) return 0 // NOSONAR: !(x > 0) also rejects NaN, x <= 0 would not
  const ev = Math.log2(luma / PV2_MID_GREY)
  return (
    t.highlights * PV2_HIGHLIGHTS.ev * smoothstep(PV2_HIGHLIGHTS.from, PV2_HIGHLIGHTS.to, ev) +
    t.shadows * PV2_SHADOWS.ev * (1 - smoothstep(PV2_SHADOWS.from, PV2_SHADOWS.to, ev)) +
    t.whites * PV2_WHITES.ev * smoothstep(PV2_WHITES.from, PV2_WHITES.to, ev) +
    t.blacks * PV2_BLACKS.ev * (1 - smoothstep(PV2_BLACKS.from, PV2_BLACKS.to, ev)) +
    t.contrast * PV2_CONTRAST.slope * Math.min(Math.max(ev, PV2_CONTRAST.min), PV2_CONTRAST.max)
  )
}

/**
 * Applies the tone sliders to a linear Rec.2020 colour.
 * @param work - Linear Rec.2020.
 * @param t - The tone sliders (-1..1).
 * @returns The colour scaled by its tone gain.
 */
export function applyPv2Tone(work: [number, number, number], t: Pv2Tone): [number, number, number] {
  const luma = REC2020_LUMA[0] * work[0] + REC2020_LUMA[1] * work[1] + REC2020_LUMA[2] * work[2]
  const g = 2 ** pv2ToneEv(luma, t)
  return [work[0] * g, work[1] * g, work[2] * g]
}
