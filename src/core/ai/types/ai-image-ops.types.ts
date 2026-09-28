export interface Tile {
  x: number
  y: number
  w: number
  h: number
}

export interface TiledModelOptions {
  /** Square tile edge fed to the model (default 224). */
  tileSize?: number
  /** Pixels of overlap between neighboring tiles (default 16). */
  overlap?: number
  /** Output-size multiplier the model produces (default 1). */
  scale?: number
  /** Aborts the run at the next tile boundary (inference itself can't be interrupted). */
  signal?: AbortSignal
  /** Reports 0..1 progress after each tile. */
  onProgress?: (fraction: number) => void
}

/** Inputs to `accumulateTile`. */
export interface TileAccumulation {
  outData: Float32Array
  ow: number
  oh: number
  x: number
  y: number
  scale: number
  overlap: number
  outW: number
  outH: number
  acc: Float32Array
  weightSum: Float32Array
}
