import { COMBINE_CODES } from "@/core/render/constants"
import { hslToRgb } from "@/core/color/helpers"

/**
 * CombineMode → the coverage shader's `uCombineMode` int (same codes in the WebGL2 and WebGPU shaders).
 * @param mode - The combine mode.
 * @returns The shader's integer code.
 */
export function combineCode(mode: string): number {
  return Object.hasOwn(COMBINE_CODES, mode) ? COMBINE_CODES[mode] : 0
}

/**
 * IEEE-754 half-precision (uint16 bits) → float32, for HALF_FLOAT / rgba16float readbacks.
 * @param h - The half-float bits.
 * @returns The float value.
 */
export function halfToFloat(h: number): number {
  const sign = (h & 0x8000) >> 15
  const exponent = (h & 0x7c00) >> 10
  const fraction = h & 0x03ff
  let value: number
  if (exponent === 0)
    value = fraction / 1024 / 16384 // subnormal: 2^-24 scale
  else if (exponent === 0x1f) value = fraction ? Number.NaN : Infinity
  else value = (1 + fraction / 1024) * Math.pow(2, exponent - 15)
  return sign ? -value : value
}

/**
 * A colour-grading wheel → the RGB offset the WebGL2 and WebGPU adjust shaders add (same in both).
 * @param wheel - Hue in degrees and saturation 0-100.
 * @returns The tint to add.
 */
export function wheelTint(wheel: { hue: number; sat: number }): [number, number, number] {
  const [r, g, b] = hslToRgb(wheel.hue, 1, 0.5)
  const s = wheel.sat / 100
  return [(r - 0.5) * s, (g - 0.5) * s, (b - 0.5) * s]
}
