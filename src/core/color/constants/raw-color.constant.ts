/**
 * Constants for the RAW Process Version 2 input transform (ADR-0022): LibRaw's output curve, the linear working
 * space, safe fallbacks for missing camera colour data and caps for untrusted metadata.
 */

import type { Mat3 } from "@/core/color/types/raw-color.types"

/** LibRaw/dcraw default output curve (BT.709 power 0.45, toe slope 4.5). libraw-wasm ignores `gamm`, so we invert it. */
export const LIBRAW_GAMMA: readonly [number, number] = [0.45, 4.5]

/**
 * Exposure (EV) added to every PV2 RAW before the user's Exposure. Camera JPEGs sit ~1 EV above LibRaw's
 * unscaled linear output (Batch 1: mean gap 1.13 EV over 101 CR2). ponytail: one global value; per-camera
 * DNG BaselineExposure overrides it when the file has one.
 */
export const DEFAULT_BASELINE_EV = 1.0

/** Neutral reference of the Temp slider: 5500 K is "As Shot" for PV2 RAW (and the non-RAW identity). */
export const AS_SHOT_REFERENCE_K = 5500

/** Fallback as-shot white when the file has no usable colour data. */
export const DAYLIGHT_K = 5500

/** Lightroom-like tint units per CIE 1960 Duv (magenta positive, below the Planckian locus). */
export const TINT_PER_DUV = -3000

/** Displayed Kelvin is clamped to this range. */
export const KELVIN_RANGE: readonly [number, number] = [2000, 50000]

/** Linear sRGB (Rec.709 primaries, D65) → linear Rec.2020 (D65). */
export const SRGB_TO_REC2020: Mat3 = [
  0.627404, 0.329283, 0.043313, 0.069097, 0.91954, 0.011362, 0.016391, 0.088013, 0.895595
]

/** Linear Rec.2020 (D65) → linear sRGB (Rec.709 primaries, D65). */
export const REC2020_TO_SRGB: Mat3 = [
  1.660491, -0.587641, -0.07285, -0.124551, 1.1329, -0.008349, -0.018151, -0.100579, 1.11873
]

/** Identity 3×3 matrix (row-major). */
export const IDENTITY_MAT3: Mat3 = [1, 0, 0, 0, 1, 0, 0, 0, 1]

/** Largest absolute matrix coefficient accepted from a file (real ones stay well under 4). */
export const MAX_MATRIX_COEFF = 16

/** Longest side accepted for a linear image (decoded or read back from the cache). */
export const MAX_LINEAR_SIDE = 20000

/** Largest pixel count accepted for a linear image. */
export const MAX_LINEAR_PIXELS = 120_000_000

/** Half-float bits of 1.0 (the alpha of every linear pixel). */
export const HALF_ONE = 0x3c00

/** Magic prefix of the cached linear preview asset. */
export const LINEAR_CACHE_MAGIC = "LUMENLIN1"

/** Largest header accepted from a cached linear preview, in bytes. */
export const MAX_LINEAR_HEADER_BYTES = 4096
