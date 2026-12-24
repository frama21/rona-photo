/**
 * Camera colour for RAW Process Version 2 (ADR-0022): sanitising LibRaw's colour data, the as-shot white's
 * temperature/tint, the camera → working → display matrices and the Temp slider's Kelvin display.
 * React-free and worker-safe. Every input from a file is untrusted: bad data falls back, never throws.
 */

import type { LibRawColorData, Mat3, RawColor } from "@/core/color/types"
import {
  AS_SHOT_REFERENCE_K,
  DAYLIGHT_K,
  DEFAULT_BASELINE_EV,
  IDENTITY_MAT3,
  KELVIN_RANGE,
  MAKE_BASELINE_EV,
  MAX_MATRIX_COEFF,
  NEW_FORMAT_BASELINE_EV,
  SRGB_TO_REC2020,
  TINT_PER_DUV
} from "@/core/color/constants"

/**
 * Row-major 3×3 product `a, b`.
 * @param a - Left matrix.
 * @param b - Right matrix.
 * @returns The product.
 */
export function mulMat3(a: Mat3, b: Mat3): Mat3 {
  const out: number[] = []
  for (let r = 0; r < 3; r++)
    for (let c = 0; c < 3; c++) out.push(a[r * 3] * b[c] + a[r * 3 + 1] * b[3 + c] + a[r * 3 + 2] * b[6 + c])
  return out as unknown as Mat3
}

/**
 * Applies a row-major 3×3 matrix to a colour.
 * @param m - The matrix.
 * @param r - Red.
 * @param g - Green.
 * @param b - Blue.
 * @returns The transformed colour.
 */
export function applyMat3(m: Mat3, r: number, g: number, b: number): [number, number, number] {
  return [m[0] * r + m[1] * g + m[2] * b, m[3] * r + m[4] * g + m[5] * b, m[6] * r + m[7] * g + m[8] * b]
}

/**
 * Inverse of a 3×3 matrix.
 * @param m - The matrix.
 * @returns The inverse, or null when singular.
 */
export function invertMat3(m: Mat3): Mat3 | null {
  const [a, b, c, d, e, f, g, h, i] = m
  const A = e * i - f * h
  const B = -(d * i - f * g)
  const C = d * h - e * g
  const det = a * A + b * B + c * C
  if (!Number.isFinite(det) || Math.abs(det) < 1e-12) return null
  const k = 1 / det
  return [
    A * k,
    -(b * i - c * h) * k,
    (b * f - c * e) * k,
    B * k,
    (a * i - c * g) * k,
    -(a * f - c * d) * k,
    C * k,
    -(a * h - b * g) * k,
    (a * e - b * d) * k
  ]
}

/**
 * Reads the top-left 3×3 of an untrusted `number[][]` (LibRaw's 3×4 / 4×3 matrices).
 * @param value - The candidate matrix.
 * @returns The matrix, or null when missing, non-finite, out of range or all zero.
 */
export function readMat3(value: unknown): Mat3 | null {
  if (!Array.isArray(value) || value.length < 3) return null
  const out: number[] = []
  for (let r = 0; r < 3; r++) {
    const row: unknown = value[r]
    if (!Array.isArray(row) || row.length < 3) return null
    for (let c = 0; c < 3; c++) {
      const v: unknown = row[c]
      if (typeof v !== "number" || !Number.isFinite(v) || Math.abs(v) > MAX_MATRIX_COEFF) return null
      out.push(v)
    }
  }
  return out.some(v => v !== 0) ? (out as unknown as Mat3) : null
}

/**
 * Correlated colour temperature and CIE 1960 Duv of an XYZ white (McCamy CCT, Krystek Planckian locus).
 * @param X - CIE X.
 * @param Y - CIE Y.
 * @param Z - CIE Z.
 * @returns Kelvin and Duv, or null for a degenerate white.
 */
export function cctAndDuv(X: number, Y: number, Z: number): { kelvin: number; duv: number } | null {
  const sum = X + Y + Z
  const d = X + 15 * Y + 3 * Z
  if (!(sum > 0) || !(d > 0) || !(Y > 0)) return null // NOSONAR: !(x > 0) also rejects NaN, x <= 0 would not
  const x = X / sum
  const y = Y / sum
  const n = (x - 0.332) / (0.1858 - y)
  const kelvin = 449 * n ** 3 + 3525 * n ** 2 + 6823.3 * n + 5520.33
  if (!Number.isFinite(kelvin)) return null
  const T = Math.min(Math.max(kelvin, 1000), 15000)
  const up =
    (0.860117757 + 1.54118254e-4 * T + 1.28641212e-7 * T * T) / (1 + 8.42420235e-4 * T + 7.08145163e-7 * T * T)
  const vp =
    (0.317398726 + 4.22806245e-5 * T + 4.20481691e-8 * T * T) / (1 - 2.89741816e-5 * T + 1.61456053e-7 * T * T)
  const u = (4 * X) / d
  const v = (6 * Y) / d
  const duv = Math.sign(v - vp) * Math.hypot(u - up, v - vp)
  return { kelvin, duv }
}

/**
 * Sanitises LibRaw's colour data into what the PV2 pipeline needs. Never throws: a missing or broken matrix
 * falls back to identity, a missing white to daylight; the baseline is the neutral {@link DEFAULT_BASELINE_EV} plus
 * the maker's {@link MAKE_BASELINE_EV} and the file's DNG BaselineExposure.
 * @param color - LibRaw's `color_data` (untrusted).
 * @param make - The camera maker (LibRaw's `normalized_make`, untrusted), for its baseline exposure.
 * @param model - The camera model (untrusted), for the newly supported formats.
 * @param fileName - The file's name, for the newly supported formats.
 * @returns The camera colour.
 */
export function parseRawColor(
  color: LibRawColorData | null | undefined,
  make?: unknown,
  model?: unknown,
  fileName?: string
): RawColor {
  const camToSrgb = readMat3(color?.rgb_cam) ?? IDENTITY_MAT3
  let asShotKelvin = DAYLIGHT_K
  let asShotTint = 0
  const mul = color?.cam_mul
  const camXyz = readMat3(color?.cam_xyz)
  const xyzFromCam = camXyz ? invertMat3(camXyz) : null
  if (Array.isArray(mul) && xyzFromCam && mul.slice(0, 3).every(v => typeof v === "number" && v > 0 && v < 1e6)) {
    const [r, g, b] = mul as number[]
    // The as-shot illuminant as the camera saw it: the channel response the multipliers neutralise.
    const [X, Y, Z] = applyMat3(xyzFromCam, g / r, 1, g / b)
    const white = cctAndDuv(X, Y, Z)
    if (white) {
      asShotKelvin = Math.round(Math.min(Math.max(white.kelvin, KELVIN_RANGE[0]), KELVIN_RANGE[1]))
      asShotTint = Math.round(Math.min(Math.max(white.duv * TINT_PER_DUV, -150), 150))
    }
  }
  const be = color?.dng_levels?.baseline_exposure
  const baselineExposure =
    (typeof be === "number" && Number.isFinite(be) && Math.abs(be) <= 4
      ? DEFAULT_BASELINE_EV + be
      : DEFAULT_BASELINE_EV) + makeBaselineEv(make, model, fileName)
  return { camToSrgb, asShotKelvin, asShotTint, baselineExposure }
}

/**
 * Camera RGB → linear Rec.2020 working space.
 * @param color - The camera colour.
 * @returns The matrix the ADJUST prologue applies.
 */
export function cameraToWorking(color: RawColor): Mat3 {
  return mulMat3(SRGB_TO_REC2020, color.camToSrgb)
}

/**
 * The Kelvin the Temp slider shows for a PV2 RAW: the stored value's shift from 5500 K ("As Shot"), in mireds,
 * applied to the file's as-shot temperature.
 * @param storedTemp - The stored Temp value (5500 = As Shot).
 * @param asShotKelvin - The file's as-shot temperature.
 * @returns The Kelvin to display.
 */
export function displayKelvin(storedTemp: number, asShotKelvin: number): number {
  const mired = 1e6 / asShotKelvin + 1e6 / storedTemp - 1e6 / AS_SHOT_REFERENCE_K
  const k = mired > 0 ? 1e6 / mired : KELVIN_RANGE[1]
  return Math.round(Math.min(Math.max(k, KELVIN_RANGE[0]), KELVIN_RANGE[1]))
}

/**
 * Inverse of {@link displayKelvin}: the stored Temp value that shows `kelvin` (e.g. an XMP Temperature).
 * @param kelvin - The Kelvin to show.
 * @param asShotKelvin - The file's as-shot temperature.
 * @returns The stored Temp value.
 */
export function storedTempForKelvin(kelvin: number, asShotKelvin: number): number {
  const mired = 1e6 / kelvin - 1e6 / asShotKelvin + 1e6 / AS_SHOT_REFERENCE_K
  const t = mired > 0 ? 1e6 / mired : KELVIN_RANGE[1]
  return Math.round(Math.min(Math.max(t, KELVIN_RANGE[0]), KELVIN_RANGE[1]))
}

/**
 * Soft gamut mapping for one linear colour: out-of-gamut (negative) channels are pulled toward the colour's own
 * luminance just far enough to reach zero, instead of being hard-clipped (which shifts hue).
 * @param r - Red.
 * @param g - Green.
 * @param b - Blue.
 * @returns The in-gamut colour (still unbounded above).
 */
export function compressGamut(r: number, g: number, b: number): [number, number, number] {
  const mn = Math.min(r, g, b)
  if (mn >= 0) return [r, g, b]
  const l = 0.2126 * r + 0.7152 * g + 0.0722 * b
  if (l <= 0) return [0, 0, 0]
  const t = l / (l - mn)
  return [Math.max(l + (r - l) * t, 0), Math.max(l + (g - l) * t, 0), Math.max(l + (b - l) * t, 0)]
}

/**
 * The baseline exposure of a camera maker (their raw white levels sit at different distances from middle grey).
 * A newly supported format or body in {@link NEW_FORMAT_BASELINE_EV} takes the place of the maker's value.
 * Unknown or untrusted makers get 0 (the neutral global default).
 * @param make - The camera maker (untrusted).
 * @param model - The camera model (untrusted).
 * @param fileName - The file's name; its extension names the format.
 * @returns The EV.
 */
export function makeBaselineEv(make: unknown, model?: unknown, fileName?: string): number {
  if (typeof make !== "string") return 0
  const key = make.trim().toLowerCase()
  const format = fileName?.match(/\.(\w+)$/)?.[1]
  for (const part of [model, format]) {
    if (typeof part !== "string") continue
    const own = `${key} ${part.trim().toLowerCase()}`
    if (Object.hasOwn(NEW_FORMAT_BASELINE_EV, own)) return NEW_FORMAT_BASELINE_EV[own]
  }
  return Object.hasOwn(MAKE_BASELINE_EV, key) ? MAKE_BASELINE_EV[key] : 0
}
