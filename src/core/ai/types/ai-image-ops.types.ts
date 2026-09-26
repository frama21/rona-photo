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
