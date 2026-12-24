/**
 * Turns a file's colour description (an embedded ICC profile, or a named encoding) into a {@link ColorTransform}.
 * ICC profiles come from untrusted files: every offset is bounds-checked, and anything that is not a plain matrix/TRC
 * or grey profile is "not understood" (undefined).
 */

import { MAX_ICC_CURVE, MAX_ICC_TAGS, P3_TO_SRGB, REC2020_TO_SRGB, SRGB_D50_XYZ } from "@/core/color/constants"
import type { ColorTransform, Curve, Mat3 } from "@/core/color/types"
import { clamp01 } from "@/core/helpers"
import { srgbToLinear } from "./conversions.helpers"
import { invertMat3, mulMat3 } from "./raw-color.helpers"

/**
 * A transform whose three channels share one curve.
 * @param curve - Encoded value to linear.
 * @param matrix - To linear sRGB, or null.
 * @returns The transform.
 */
function sameCurves(curve: Curve, matrix: Mat3 | null): ColorTransform {
  return { curves: [curve, curve, curve], matrix }
}

/**
 * The transform of a named encoding.
 * @param primaries - "srgb" (BT.709), "p3" (D65) or "bt2020"; anything else is not understood.
 * @param transfer - "srgb", "bt709" (shown like sRGB, as browsers do), "linear" or "gamma"; HDR curves are not.
 * @param gamma - For "gamma": the encoding exponent (e.g. 0.4545).
 * @returns The transform; null when the encoding is sRGB already; undefined when not understood.
 */
export function namedColorTransform(
  primaries: string | null,
  transfer: string | null,
  gamma?: number | null
): ColorTransform | null | undefined {
  const matrices: Record<string, Mat3 | null> = { srgb: null, p3: P3_TO_SRGB, bt2020: REC2020_TO_SRGB }
  if (primaries === null || !Object.hasOwn(matrices, primaries)) return undefined
  let curve: Curve
  if (transfer === "srgb" || transfer === "bt709") {
    if (primaries === "srgb") return null
    curve = srgbToLinear
  } else if (transfer === "linear") curve = v => v
  else if (transfer === "gamma" && gamma && gamma > 0) curve = v => v ** (1 / gamma)
  else return undefined
  return sameCurves(curve, matrices[primaries])
}

/**
 * Four characters of a profile.
 * @param icc - The profile.
 * @param at - Offset.
 * @returns The signature.
 */
export function sig(icc: Uint8Array, at: number): string {
  return String.fromCodePoint(...icc.subarray(at, at + 4))
}

/**
 * The tags of a profile, by signature; only those that lie inside the file.
 * @param icc - The profile.
 * @param view - A view of it.
 * @returns Offset and size by tag.
 */
export function iccTags(icc: Uint8Array, view: DataView): Map<string, { at: number; size: number }> {
  const tags = new Map<string, { at: number; size: number }>()
  const count = Math.min(view.getUint32(128), MAX_ICC_TAGS)
  for (let i = 0; i < count && 132 + i * 12 + 12 <= icc.length; i++) {
    const entry = 132 + i * 12
    const at = view.getUint32(entry + 4)
    const size = view.getUint32(entry + 8)
    if (size >= 12 && at + size <= icc.length) tags.set(sig(icc, entry), { at, size })
  }
  return tags
}

/**
 * A `para` curve (ICC.1 parametric types 0 to 4).
 * @param view - The profile.
 * @param at - The tag's offset.
 * @param size - The tag's size.
 * @returns The curve, or undefined.
 */
function parametricCurve(view: DataView, at: number, size: number): Curve | undefined {
  const type = view.getUint16(at + 8)
  const count = [1, 3, 4, 5, 7][type]
  if (!count || size < 12 + count * 4) return undefined
  const p = Array.from({ length: count }, (_, i) => view.getInt32(at + 12 + i * 4) / 65536)
  const g = p[0]
  if (g <= 0) return undefined
  if (type === 0) return v => clamp01(v ** g)
  const [, a, b] = p
  if (type < 3) {
    const c = type === 2 ? p[3] : 0
    return v => clamp01((a * v + b > 0 ? (a * v + b) ** g : 0) + c)
  }
  const [c, d, e = 0, f = 0] = p.slice(3)
  return v => clamp01(v >= d ? Math.max(a * v + b, 0) ** g + e : c * v + f)
}

/**
 * A tone curve tag (`curv` or `para`).
 * @param icc - The profile.
 * @param view - A view of it.
 * @param tag - Where the tag is.
 * @returns The curve, or undefined.
 */
export function iccCurve(icc: Uint8Array, view: DataView, tag?: { at: number; size: number }): Curve | undefined {
  if (!tag) return undefined
  const { at, size } = tag
  if (sig(icc, at) === "para") return parametricCurve(view, at, size)
  if (sig(icc, at) !== "curv") return undefined
  const n = view.getUint32(at + 8)
  if (n === 0) return v => v
  if (n > MAX_ICC_CURVE || size < 12 + n * 2) return undefined
  if (n === 1) {
    const gamma = view.getUint16(at + 12) / 256
    return v => v ** gamma
  }
  const table = Float32Array.from({ length: n }, (_, i) => view.getUint16(at + 12 + i * 2) / 65535)
  return v => {
    const x = clamp01(v) * (n - 1)
    const i = Math.min(Math.floor(x), n - 2)
    return table[i] + (table[i + 1] - table[i]) * (x - i)
  }
}

/**
 * The matrix from a matrix/TRC profile's RGB to linear sRGB.
 * @param icc - The profile.
 * @param view - A view of it.
 * @param tags - Its tags.
 * @returns The matrix, or undefined.
 */
function colorantMatrix(
  icc: Uint8Array,
  view: DataView,
  tags: Map<string, { at: number; size: number }>
): Mat3 | undefined {
  const m = new Array<number>(9)
  for (const [col, name] of ["rXYZ", "gXYZ", "bXYZ"].entries()) {
    const tag = tags.get(name)
    if (!tag || tag.size < 20 || sig(icc, tag.at) !== "XYZ ") return undefined
    for (let row = 0; row < 3; row++) m[row * 3 + col] = view.getInt32(tag.at + 8 + row * 4) / 65536
  }
  return mulMat3(invertMat3(SRGB_D50_XYZ)!, m as unknown as Mat3)
}

/**
 * The transform of an embedded ICC profile.
 * @param icc - The profile's bytes.
 * @returns The transform, or undefined for anything but a matrix/TRC RGB or a grey profile with an XYZ connection
 * space (lookup-table profiles included).
 */
export function iccColorTransform(icc: Uint8Array): ColorTransform | undefined {
  if (icc.length < 132 || sig(icc, 36) !== "acsp" || sig(icc, 20) !== "XYZ ") return undefined
  const view = new DataView(icc.buffer, icc.byteOffset, icc.byteLength)
  const tags = iccTags(icc, view)
  const space = sig(icc, 16)
  if (space === "GRAY") {
    const curve = iccCurve(icc, view, tags.get("kTRC"))
    return curve && sameCurves(curve, null)
  }
  // A profile with lookup tables means them, not its matrix.
  if (space !== "RGB " || tags.has("A2B0")) return undefined
  const curves = ["rTRC", "gTRC", "bTRC"].map(name => iccCurve(icc, view, tags.get(name)))
  const matrix = colorantMatrix(icc, view, tags)
  if (!matrix || curves.includes(undefined)) return undefined
  return { curves: curves as unknown as ColorTransform["curves"], matrix }
}
