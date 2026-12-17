/**
 * Transfer functions for the PV2 RAW path: undoing LibRaw's output curve and packing linear values into half
 * floats (the GPU texture format). React-free and worker-safe.
 */

import { HALF_ONE, LIBRAW_GAMMA } from "@/core/color/constants"

/**
 * Coefficients of dcraw/LibRaw `gamma_curve(pwr, ts)` (port of its 48-step bisection).
 * @param pwr - Power of the curve (0.45 for BT.709).
 * @param ts - Slope of the linear toe (4.5 for BT.709).
 * @returns `[pwr, ts, breakpoint, linear-part end, offset]`.
 */
export function libRawCurveCoefficients(pwr: number, ts: number): [number, number, number, number, number] {
  const g: [number, number, number, number, number] = [pwr, ts, 0, 0, 0]
  const bnd = [0, 0]
  bnd[ts >= 1 ? 1 : 0] = 1
  if (ts && (ts - 1) * (pwr - 1) <= 0) {
    for (let i = 0; i < 48; i++) {
      g[2] = (bnd[0] + bnd[1]) / 2
      bnd[(Math.pow(g[2] / ts, -pwr) - 1) / pwr - 1 / g[2] > -1 ? 1 : 0] = g[2]
    }
    g[3] = g[2] / ts
    g[4] = g[2] * (1 / pwr - 1)
  }
  return g
}

/**
 * Undoes LibRaw's output curve for one value.
 * @param encoded - The curve-encoded value, 0-1.
 * @param g - Coefficients from {@link libRawCurveCoefficients}.
 * @returns The linear value, 0-1.
 */
export function libRawCurveToLinear(encoded: number, g: readonly number[]): number {
  return encoded < g[2] ? encoded / g[1] : Math.pow((encoded + g[4]) / (1 + g[4]), 1 / g[0])
}

/**
 * Applies LibRaw's output curve to one value (the inverse of {@link libRawCurveToLinear}).
 * @param linear - The linear value, 0-1.
 * @param g - Coefficients from {@link libRawCurveCoefficients}.
 * @returns The encoded value, 0-1.
 */
export function linearToLibRawCurve(linear: number, g: readonly number[]): number {
  return linear < g[3] ? linear * g[1] : Math.pow(linear, g[0]) * (1 + g[4]) - g[4]
}

/**
 * 16-bit LibRaw output code → linear value (callers cache it; 256 KB).
 * @returns The 65536-entry table.
 */
export function buildLibRawLinearLut(): Float32Array {
  const g = libRawCurveCoefficients(LIBRAW_GAMMA[0], LIBRAW_GAMMA[1])
  const lut = new Float32Array(65536)
  for (let i = 0; i < 65536; i++) lut[i] = libRawCurveToLinear(i / 65535, g)
  return lut
}

/**
 * Rounds a float to IEEE 754 half-float bits (round to nearest; overflow → infinity; NaN → 0).
 * @param value - The value.
 * @returns The 16 half-float bits.
 */
export function toHalf(value: number): number {
  if (Number.isNaN(value)) return 0
  const sign = value < 0 || Object.is(value, -0) ? 0x8000 : 0
  const a = Math.abs(value)
  if (a >= 65520) return sign | 0x7c00
  if (a < 2 ** -14) return sign | Math.round(a * 2 ** 24)
  let e = Math.floor(Math.log2(a))
  if (2 ** e > a) e--
  else if (2 ** (e + 1) <= a) e++
  let mant = Math.round((a / 2 ** e - 1) * 1024)
  if (mant === 1024) {
    mant = 0
    e++
  }
  return sign | ((e + 15) << 10) | mant
}

/**
 * A fast float → half encoder (bit arithmetic on its own scratch buffers; same rounding as {@link toHalf} for
 * finite values). One per hot loop.
 * @returns The encoder.
 */
export function createHalfEncoder(): (value: number) => number {
  const f = new Float32Array(1)
  const u = new Uint32Array(f.buffer)
  return (value: number): number => {
    if (Number.isNaN(value)) return 0
    f[0] = value
    const x = u[0]
    const sign = (x >>> 16) & 0x8000
    const e = ((x >>> 23) & 0xff) - 112
    const m = x & 0x7fffff
    if (e <= 0) return e < -10 ? sign : sign | ((((m | 0x800000) >>> (1 - e)) + 0x1000) >>> 13)
    if (e >= 31) return sign | 0x7c00
    return sign | Math.min((e << 10) + ((m + 0x1000) >>> 13), 0x7c00)
  }
}

/**
 * Half bits → value for all 65536 codes (256 KB), for hot loops that read half floats.
 * @returns The table.
 */
export function buildHalfToFloatTable(): Float32Array {
  const table = new Float32Array(65536)
  for (let h = 0; h < 65536; h++) table[h] = fromHalf(h)
  return table
}

/**
 * Expands IEEE 754 half-float bits to a number.
 * @param h - The 16 half-float bits.
 * @returns The value.
 */
export function fromHalf(h: number): number {
  const sign = h & 0x8000 ? -1 : 1
  const e = (h >>> 10) & 0x1f
  const m = h & 0x3ff
  if (e === 0) return sign * m * 2 ** -24
  if (e === 31) return m ? Number.NaN : sign * Infinity
  return sign * (1 + m / 1024) * 2 ** (e - 15)
}

/**
 * sRGB OETF (encode) for one linear value, clamped to 0-1.
 * @param c - The linear value.
 * @returns The encoded value, 0-1.
 */
export function linearToSrgb(c: number): number {
  if (!(c > 0)) return 0 // NOSONAR: !(x > 0) also rejects NaN, x <= 0 would not
  if (c >= 1) return 1
  return c <= 0.0031308 ? c * 12.92 : 1.055 * Math.pow(c, 1 / 2.4) - 0.055
}

/**
 * Converts rows of LibRaw's packed 16-bit pixels to half-float RGBA (alpha 1) — the same values
 * `buildLinearImage` produces at full size, one strip at a time, so a 48 MP RAW never exists as a whole
 * linear image.
 * @param src - LibRaw's packed pixels (`colors` per pixel).
 * @param width - Image width.
 * @param colors - Channels per source pixel (3, or 1 for monochrome).
 * @param lut - 16-bit code → linear value.
 * @param y0 - First row.
 * @param rows - Row count.
 * @param out - Destination, at least `width × rows × 4` halves.
 * @param toHalf - Half-float encoder (reused across strips).
 */
export function linearRowsToHalf( // NOSONAR: per-strip hot path; positional args avoid an allocation per strip
  src: Uint16Array,
  width: number,
  colors: number,
  lut: Float32Array,
  y0: number,
  rows: number,
  out: Uint16Array,
  toHalf: (v: number) => number
): void {
  const base = y0 * width
  for (let p = 0; p < width * rows; p++) {
    const s = (base + p) * colors
    for (let ch = 0; ch < 3; ch++) out[p * 4 + ch] = toHalf(lut[src[s + (colors === 3 ? ch : 0)]])
    out[p * 4 + 3] = HALF_ONE
  }
}
