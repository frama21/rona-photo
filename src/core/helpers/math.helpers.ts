/**
 * Limits a value to a range.
 * @param value - The value.
 * @param min - Lower bound.
 * @param max - Upper bound.
 * @returns The clamped value.
 */
export function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value))
}

/**
 * Clamp to [0, 1]. The single implementation (was duplicated in export and AI ops).
 * @param v - The value.
 * @returns The value within 0-1.
 */
export function clamp01(v: number): number {
  if (v < 0) return 0
  if (v > 1) return 1
  return v
}

/**
 * Linear interpolation between two numbers.
 * @param a - Value at t = 0.
 * @param b - Value at t = 1.
 * @param t - Interpolation factor.
 * @returns The interpolated value.
 */
export function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t
}

/**
 * Maps a value from one range to another (linear, not clamped).
 * @param value - The value.
 * @param inMin - Input range start.
 * @param inMax - Input range end.
 * @param outMin - Output range start.
 * @param outMax - Output range end.
 * @returns The mapped value; `outMin` for an empty input range.
 */
export function mapRange(value: number, inMin: number, inMax: number, outMin: number, outMax: number): number {
  if (inMax === inMin) return outMin
  return outMin + ((value - inMin) / (inMax - inMin)) * (outMax - outMin)
}

/**
 * Hermite smoothstep, as in GLSL.
 * @param edge0 - Where the ramp starts.
 * @param edge1 - Where the ramp ends.
 * @param x - The input.
 * @returns 0 before the ramp, 1 after it, smooth in between.
 */
export function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = clamp((x - edge0) / (edge1 - edge0), 0, 1)
  return t * t * (3 - 2 * t)
}

/**
 * Round to a given number of decimals, avoiding float drift (0.1 + 0.2 issues).
 * @param value - The value.
 * @param decimals - Number of decimals to keep.
 * @returns The rounded value.
 */
export function roundTo(value: number, decimals: number): number {
  const f = 10 ** decimals
  return Math.round((value + Number.EPSILON) * f) / f
}

/**
 * Converts degrees to radians.
 * @param deg - The angle in degrees.
 * @returns The angle in radians.
 */
export function degToRad(deg: number): number {
  return (deg * Math.PI) / 180
}

/**
 * Wraps degrees into (-180, 180], e.g. for absolute-angle drag handles.
 * @param deg - The angle in degrees.
 * @returns The equivalent angle in (-180, 180].
 */
export function normalizeAngleDeg(deg: number): number {
  const wrapped = ((deg % 360) + 360) % 360
  return wrapped > 180 ? wrapped - 360 : wrapped
}
