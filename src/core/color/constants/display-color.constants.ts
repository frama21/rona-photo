/** Constants for converting a file's colour space to sRGB. */

import type { Mat3 } from "@/core/color/types"

/** Linear Display P3 (D65) → linear sRGB. */
export const P3_TO_SRGB: Mat3 = [
  1.2249401, -0.2249404, 0, -0.0420569, 1.0420571, 0, -0.0196376, -0.0786361, 1.0982735
]

/** sRGB colorants as XYZ columns adapted to D50, the profile connection space of ICC. */
export const SRGB_D50_XYZ: Mat3 = [
  0.4360747, 0.3850649, 0.1430804, 0.2225045, 0.7168786, 0.0606169, 0.0139322, 0.0971045, 0.7141733
]

/** Largest tag table and curve table accepted from an ICC profile. */
export const MAX_ICC_TAGS = 256
export const MAX_ICC_CURVE = 65536

/** Entries of the sRGB encoding table: fine enough for 16-bit output (worst error below 0.01 of an 8-bit step). */
export const SRGB_STEPS = 65536
