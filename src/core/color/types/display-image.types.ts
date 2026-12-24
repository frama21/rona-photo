import type { LinearImage, Mat3 } from "./raw-color.types"

/**
 * A non-RAW photo with more than 8 bits per channel: display-referred, sRGB-encoded values (sRGB primaries) as RGBA
 * half floats. It is rendered with the same maths as a bitmap; only the source texture is more precise.
 */
export interface DisplayImage {
  kind: "display"
  width: number
  height: number
  /** IEEE 754 half-float bits, 4 per pixel, top-down rows. */
  data: Uint16Array
}

/** A half-float source of the renderer. */
export type HalfImage = LinearImage | DisplayImage

/** A transfer function: encoded value to linear. */
export type Curve = (encoded: number) => number

/** How a file's colour values become linear sRGB. */
export interface ColorTransform {
  /** Encoded value (0..1) to linear, per channel. */
  curves: readonly [Curve, Curve, Curve]
  /** Linear file primaries to linear sRGB; null when they already are sRGB (or the file is grey). */
  matrix: Mat3 | null
}
