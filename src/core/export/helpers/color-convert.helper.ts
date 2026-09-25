/**
 * Output color-space conversion (PRD FR-EXP-002 "Color Space", TDD §3.3). The
 * renderer emits display-referred **sRGB**-encoded values; this converts them to
 * Adobe RGB (1998) or Display P3 before quantization. All three spaces share the
 * D65 white point, so there is NO chromatic adaptation — one 3×3 primaries
 * matrix (sRGB-linear → target-linear) plus the target's encoding gamma. That is
 * why Little-CMS is not needed for the offered spaces (see icc-profiles.ts for
 * the profile tags the viewer reads to interpret these pixels).
 */
import { srgbToLinear, linearToSrgb } from "@/core/color/helpers/conversions.helper"
import type { ExportColorSpace } from "@/shared/entities/preset"
import { clamp01 } from "@/core/helpers"

// sRGB-linear → target-linear, D65 (standard primaries, Lindbloom). Every row
// sums to 1, so neutral grays map to themselves and never pick up a tint.
const M_DISPLAY_P3 = [
  [0.8224621, 0.177538, 0.0],
  [0.0331941, 0.9668058, 0.0],
  [0.0170827, 0.0723974, 0.9105199]
] as const

const M_ADOBE_RGB = [
  [0.715165, 0.284835, 0.0],
  [0.0, 1.0, 0.0],
  [0.0, 0.041176, 0.958824]
] as const

/** Adobe RGB (1998) encoding gamma = 563/256. */
const ADOBE_GAMMA = 2.19921875

interface Conversion {
  m: readonly (readonly number[])[]
  encode: (linear: number) => number
}

/**
 * The matrix and transfer function for converting sRGB into an export colour space.
 * @param space - The export colour space.
 * @returns The conversion, or null for sRGB.
 */
function conversionFor(space: ExportColorSpace): Conversion | null {
  if (space === "adobe-rgb") return { m: M_ADOBE_RGB, encode: v => Math.pow(clamp01(v), 1 / ADOBE_GAMMA) }
  if (space === "display-p3") return { m: M_DISPLAY_P3, encode: v => linearToSrgb(clamp01(v)) }
  return null // "srgb" is a no-op (the render output is already sRGB)
}

/**
 * One sRGB-encoded triplet (0..1) → `conv`-encoded triplet (0..1).
 * @param r - Red, sRGB-encoded.
 * @param g - Green, sRGB-encoded.
 * @param b - Blue, sRGB-encoded.
 * @param conv - The target space's conversion.
 * @returns The converted red, green and blue.
 */
function convert(r: number, g: number, b: number, conv: Conversion): [number, number, number] {
  const lr = srgbToLinear(r)
  const lg = srgbToLinear(g)
  const lb = srgbToLinear(b)
  const { m, encode } = conv
  return [
    encode(m[0][0] * lr + m[0][1] * lg + m[0][2] * lb),
    encode(m[1][0] * lr + m[1][1] * lg + m[1][2] * lb),
    encode(m[2][0] * lr + m[2][1] * lg + m[2][2] * lb)
  ]
}

/**
 * Converts an RGBA float buffer (from `readFloatRGBA`, sRGB-encoded 0..1) into
 * `space`, in place, before 16-bit quantization. Alpha is untouched. A no-op for
 * "srgb".
 * @param float - The float pixels (mutated).
 * @param space - The export colour space.
 */
export function convertFloatRGBAInPlace(
  float: { data: Float32Array; width: number; height: number },
  space: ExportColorSpace
): void {
  const conv = conversionFor(space)
  if (!conv) return
  const d = float.data
  for (let i = 0; i < d.length; i += 4) {
    const [r, g, b] = convert(d[i], d[i + 1], d[i + 2], conv)
    d[i] = r
    d[i + 1] = g
    d[i + 2] = b
  }
}

/**
 * Converts an 8-bit RGBA buffer (canvas ImageData) into `space`, in place. A
 * 256-entry linearize LUT keeps it fast for full-resolution exports. No-op for
 * "srgb".
 * @param data - The RGBA bytes (mutated).
 * @param space - The export colour space.
 */
export function convert8BitRGBAInPlace(data: Uint8ClampedArray, space: ExportColorSpace): void {
  const conv = conversionFor(space)
  if (!conv) return
  const lut = new Float32Array(256)
  for (let i = 0; i < 256; i++) lut[i] = srgbToLinear(i / 255)
  const { m, encode } = conv
  for (let i = 0; i < data.length; i += 4) {
    const lr = lut[data[i]]
    const lg = lut[data[i + 1]]
    const lb = lut[data[i + 2]]
    data[i] = Math.round(encode(m[0][0] * lr + m[0][1] * lg + m[0][2] * lb) * 255)
    data[i + 1] = Math.round(encode(m[1][0] * lr + m[1][1] * lg + m[1][2] * lb) * 255)
    data[i + 2] = Math.round(encode(m[2][0] * lr + m[2][1] * lg + m[2][2] * lb) * 255)
  }
}
