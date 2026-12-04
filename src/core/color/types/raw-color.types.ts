/** Row-major 3×3 matrix. */
export type Mat3 = readonly [number, number, number, number, number, number, number, number, number]

/** Camera colour data a PV2 RAW needs downstream of the decoder (all already sanitised). */
export interface RawColor {
  /** Camera RGB (as-shot white balanced, linear) → linear sRGB primaries, rows summing to ~1. */
  camToSrgb: Mat3
  /** Correlated colour temperature of the as-shot white, in kelvin. */
  asShotKelvin: number
  /** Lightroom-like tint of the as-shot white (magenta positive). */
  asShotTint: number
  /** Exposure added before the user's, in EV. */
  baselineExposure: number
}

/** A scene-referred linear RAW image: camera RGB, as-shot WB applied, RGBA half floats (alpha 1). */
export interface LinearImage {
  kind: "linear"
  width: number
  height: number
  /** IEEE 754 half-float bits, 4 per pixel, top-down rows. */
  data: Uint16Array
  color: RawColor
  /** Set when read from a v2 cache: `ahd` is the final decode, `half` the interim half-size one. */
  source?: "ahd" | "half"
  /** Set when read from a v2 cache that knew them: the sensor size. */
  fullW?: number
  fullH?: number
}

/** The subset of LibRaw's `color_data` the input transform reads (every field untrusted). */
export interface LibRawColorData {
  cam_mul?: unknown
  rgb_cam?: unknown
  cam_xyz?: unknown
  dng_levels?: { baseline_exposure?: unknown } | null
}
