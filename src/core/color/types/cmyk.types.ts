import type { Curve } from "./display-image.types"

/**
 * One CMYK pixel to sRGB. `ink` holds C, M, Y, K in 0..1 (0 is no ink); `out` receives encoded sRGB in 0..1.
 */
export type CmykTransform = (ink: Float64Array, out: Float64Array) => void

/** The pipeline of an A2B tag: 4 inks in, 3 connection-space values out, all encoded 0..1. */
export interface A2B {
  input: Curve[]
  grid: number[]
  clut: Float32Array
  /** After the table: the output curves, then for lutAToB the matrix and the B curves. */
  output: (pcs: Float64Array) => void
  /** How the pipeline's result is read: L* or X scale, a*b* scale and offset. */
  lab: [number, number, number]
}
