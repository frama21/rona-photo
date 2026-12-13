/**
 * Constants for the RAW Process Version 2 input transform (ADR-0022): LibRaw's output curve, the linear working
 * space, safe fallbacks for missing camera colour data and caps for untrusted metadata.
 */

import type { Mat3 } from "@/core/color/types/raw-color.types"

/** LibRaw/dcraw default output curve (BT.709 power 0.45, toe slope 4.5). libraw-wasm ignores `gamm`, so we invert it. */
export const LIBRAW_GAMMA: readonly [number, number] = [0.45, 4.5]

/**
 * The global baseline exposure (EV) of a PV2 RAW: neutral. Nothing camera-specific lives here; every camera's own
 * baseline comes from {@link MAKE_BASELINE_EV} (or the file's DNG BaselineExposure).
 */
export const DEFAULT_BASELINE_EV = 0

/**
 * Baseline exposure (EV) per camera maker (keys: lower-case LibRaw `normalized_make`), added to
 * {@link DEFAULT_BASELINE_EV}. It places each maker's scene middle grey at the global standard (0.18, which every
 * bundled profile renders to L* 50); fitted jointly with the global RONA Color curve against each file's embedded
 * camera JPEG: Canon 17 CR2 (EOS 550D), Nikon 3 NEF (D3100), Sony 7 ARW (ILCE-6600), Panasonic 1 RW2 (DMC-LX7);
 * then the median best baseline over rawsamples.ch files: Fujifilm 26 RAF, Olympus 27 ORF, Pentax 21 PEF/DNG,
 * Samsung 6 SRW, Ricoh 1 DNG (GR). Fujifilm and Olympus spread in two clusters (older bodies ~0.4, X-series and
 * OM-D/PEN ~1.3), so their median is a compromise. A maker not listed gets 0. ponytail: per maker from few files; per-model or DNG BaselineExposure tables when
 * more cameras are measured.
 */
export const MAKE_BASELINE_EV: Readonly<Record<string, number>> = {
  canon: 1.36,
  nikon: 0.67,
  sony: 0.19,
  panasonic: 0.6,
  fujifilm: 0.65,
  olympus: 0.7,
  pentax: 0.5,
  samsung: 0.82,
  ricoh: 0.66
}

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
export const LINEAR_CACHE_MAGIC = "RONA-LIN1"

/** Magic of the v2 cache: RGB half floats, byte-shuffled and deflated, with the source tag in the header. */
export const LINEAR_CACHE_MAGIC_V2 = "RONALIN2"

/** Largest header accepted from a cached linear preview, in bytes. */
export const MAX_LINEAR_HEADER_BYTES = 4096
