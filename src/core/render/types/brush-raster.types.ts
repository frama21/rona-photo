export interface Vec2 {
  x: number
  y: number
}

/**
 * A stroke's own rasterized coverage (0..1), local to its own bounding box
 * so a small stroke costs proportionally little regardless of canvas size.
 */
export interface StrokePatch {
  x0: number
  y0: number
  w: number
  h: number
  /** Row-major, length w*h, one coverage value (0..1) per pixel. */
  data: Float32Array
}
