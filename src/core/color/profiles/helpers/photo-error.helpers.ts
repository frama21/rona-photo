/**
 * The photo match's hot loop (ADR-0032): the mean ΔE2000 of some blocks, the same arithmetic as `finishPv2` at Amount 1
 * followed by `srgbToLab`, but without an allocation per block and with what the parameters cannot change computed once.
 */

import type { PhotoMatch } from "@/core/entities/edit-settings"
import { REC2020_TO_SRGB } from "@/core/color/constants"
import { deltaE2000 } from "@/core/color/helpers"
import { RONA_COLOR } from "@/core/color/profiles/constants"
import type { CameraProfile, Lab } from "@/core/color/profiles/types"
import { cameraProfileFor, encodeUnclamped, hueWeight } from "./camera-profile.helpers"

/**
 * `compressGamut` into a scratch buffer instead of a new array.
 * @param out - Receives red, green, blue.
 * @param r - Red.
 * @param g - Green.
 * @param b - Blue.
 */
function compressInto(out: Float64Array, r: number, g: number, b: number): void {
  const mn = Math.min(r, g, b)
  if (mn >= 0) {
    out[0] = r
    out[1] = g
    out[2] = b
    return
  }
  const l = 0.2126 * r + 0.7152 * g + 0.0722 * b
  const t = l <= 0 ? 0 : l / (l - mn)
  out[0] = l <= 0 ? 0 : Math.max(l + (r - l) * t, 0)
  out[1] = l <= 0 ? 0 : Math.max(l + (g - l) * t, 0)
  out[2] = l <= 0 ? 0 : Math.max(l + (b - l) * t, 0)
}

/**
 * Linear Rec.2020 → linear sRGB, gamut compressed, into a scratch buffer.
 * @param out - Receives red, green, blue.
 * @param r - Red.
 * @param g - Green.
 * @param b - Blue.
 */
function toSrgbInto(out: Float64Array, r: number, g: number, b: number): void {
  const m = REC2020_TO_SRGB
  compressInto(out, m[0] * r + m[1] * g + m[2] * b, m[3] * r + m[4] * g + m[5] * b, m[6] * r + m[7] * g + m[8] * b)
}

/**
 * The look of `profileLook` in place. Match profiles and the bundled default have no chroma-gated sectors.
 * @param io - Red, green, blue; replaced by the result.
 * @param p - The profile.
 */
function lookInto(io: Float64Array, p: CameraProfile): void {
  const r = Math.min(io[0], 1)
  const g = Math.min(io[1], 1)
  const b = Math.min(io[2], 1)
  const m = (r + g + b) / 3
  const S6 = Math.sqrt(6)
  const x = (2 * r - g - b) / S6
  const y = (g - b) / Math.SQRT2
  let shift = 0
  let sat = p.saturation
  if (p.sectors.length > 0) {
    const hue = ((Math.atan2(y, x) * 180) / Math.PI + 360) % 360
    const free = 1 - hueWeight(hue, p.protect.center, p.protect.width)
    for (let i = 0; i < p.sectors.length; i++) {
      const s = p.sectors[i]
      const w = hueWeight(hue, s.center, s.width) * free
      shift += s.hueShift * w
      sat *= 1 + (s.saturation - 1) * w
    }
  }
  let x2 = x * sat
  let y2 = y * sat
  if (shift !== 0) {
    const a = (shift * Math.PI) / 180
    x2 = (x * Math.cos(a) - y * Math.sin(a)) * sat
    y2 = (x * Math.sin(a) + y * Math.cos(a)) * sat
  }
  compressInto(io, m + (2 * x2) / S6, m - x2 / S6 + y2 / Math.SQRT2, m - x2 / S6 - y2 / Math.SQRT2)
}

/**
 * An sRGB 0-255 value as linear light, as `srgbToLab` reads it.
 * @param c - 0-255.
 * @returns Linear 0-1.
 */
function linear(c: number): number {
  const v = c / 255
  return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4
}

/**
 * The CIELAB companding function.
 * @param t - Relative tristimulus.
 * @returns f(t).
 */
function labF(t: number): number {
  return t > 216 / 24389 ? Math.cbrt(t) : ((24389 / 27) * t + 16) / 116
}

/**
 * The profile-less, sRGB-encoded colour of each block: the side of the Amount mix no parameter changes.
 * @param ids - The blocks.
 * @param work - Working-space colour per block.
 * @returns Red, green, blue per listed block.
 */
function plainEncoded(ids: number[], work: Float64Array): Float64Array {
  const rgb = new Float64Array(3)
  const out = new Float64Array(ids.length * 3)
  ids.forEach((k, n) => {
    toSrgbInto(rgb, work[k * 3], work[k * 3 + 1], work[k * 3 + 2])
    for (let c = 0; c < 3; c++) out[n * 3 + c] = encodeUnclamped(rgb[c])
  })
  return out
}

/**
 * Prepares the error of some blocks.
 * @param ids - The blocks.
 * @param work - Working-space colour per block.
 * @param target - Preview colour per block, in Lab.
 * @returns The mean ΔE2000 to the preview for a profile refinement (undefined = the bundled profile).
 */
export function createBlockError(
  ids: number[],
  work: Float64Array,
  target: Lab[]
): (match: PhotoMatch | undefined) => number {
  const blocks = Int32Array.from(ids)
  const base = plainEncoded(ids, work)
  const rgb = new Float64Array(3)
  const lab: Lab = [0, 0, 0]
  return match => {
    const p = cameraProfileFor(RONA_COLOR.id, match)
    const { contrast, pivot, white } = p.curve!
    const knee = Math.pow(pivot, contrast)
    /**
     * `profileCurve` with the pivot's power taken once.
     * @param v - Scene-linear value.
     * @returns Display-linear value.
     */
    const curve = (v: number): number => {
      if (!(v > 0)) return 0 // NOSONAR: !(x > 0) also rejects NaN, x <= 0 would not
      const xa = Math.pow(v, contrast)
      return Math.min((white * xa) / (xa + knee), 1)
    }
    let sum = 0
    for (let n = 0; n < blocks.length; n++) {
      const k = blocks[n]
      toSrgbInto(rgb, curve(work[k * 3]), curve(work[k * 3 + 1]), curve(work[k * 3 + 2]))
      lookInto(rgb, p)
      const b0 = base[n * 3]
      const b1 = base[n * 3 + 1]
      const b2 = base[n * 3 + 2]
      const lr = linear(Math.max(b0 + (encodeUnclamped(rgb[0]) - b0), 0) * 255)
      const lg = linear(Math.max(b1 + (encodeUnclamped(rgb[1]) - b1), 0) * 255)
      const lb = linear(Math.max(b2 + (encodeUnclamped(rgb[2]) - b2), 0) * 255)
      const fx = labF((0.4124564 * lr + 0.3575761 * lg + 0.1804375 * lb) / 0.95047)
      const fy = labF(0.2126729 * lr + 0.7151522 * lg + 0.072175 * lb)
      const fz = labF((0.0193339 * lr + 0.119192 * lg + 0.9503041 * lb) / 1.08883)
      lab[0] = 116 * fy - 16
      lab[1] = 500 * (fx - fy)
      lab[2] = 200 * (fy - fz)
      sum += deltaE2000(lab, target[k])
    }
    return sum / Math.max(1, blocks.length)
  }
}
