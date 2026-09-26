/** A rectangle in pixels (top-down rows). */
export interface TileRect {
  x: number
  y: number
  width: number
  height: number
}

/**
 * Where one render target sits in a full-frame render, so every position-dependent effect (geometry, masks,
 * vignette, grain) computes exactly what the whole frame would at those pixels.
 */
export interface TileSpec {
  /** Full output size. */
  outputWidth: number
  outputHeight: number
  /** This target in output pixels (including any halo); the canvas must have this size. */
  rect: TileRect
  /** Full source size (before crop and geometry). */
  sourceWidth: number
  sourceHeight: number
  /** The source region uploaded with `setImage`, in source pixels. */
  sourceRegion: TileRect
}

/** Uniform values derived from a {@link TileSpec}. */
export interface TileUniforms {
  /**
   * The target's first pixel in the full output (in the backend's fragment-coordinate convention) and the full
   * output size: shaders rebuild full-frame uv as `(fragCoord + tile.xy) / tile.zw`.
   */
  tile: [number, number, number, number]
  /** Uploaded source region in source pixels (top-down): origin xy + size zw. */
  srcRegion: [number, number, number, number]
  /** Full source size in pixels. */
  srcSize: [number, number]
  outputWidth: number
  outputHeight: number
}
