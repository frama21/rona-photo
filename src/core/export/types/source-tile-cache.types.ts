/** Where cached source blocks live. One block = `SOURCE_TILE`² pixels, edge blocks padded. */
export interface TileBacking {
  readonly kind: "opfs" | "idb" | "memory"
  /** Stores block `index`. */
  write(index: number, bytes: Uint8Array): Promise<void>
  /** Loads block `index` into `into` (exactly one block long). */
  read(index: number, into: Uint8Array): Promise<void>
  /** Closes and deletes everything this backing wrote. */
  dispose(): Promise<void>
}

/** A rectangle in source pixels. */
export interface PixelRect {
  x: number
  y: number
  width: number
  height: number
}

/** What a tile cache is opened for. */
export interface SourceTileCacheInit {
  jobId: string
  imageId: string
  width: number
  height: number
  /** Bytes per pixel: 8 for half-float RGBA (RAW, high-precision), 4 for RGBA8. */
  bytesPerPixel: number
  /** Memory budget: the in-memory fallback is only used when the whole cache fits in it. */
  memoryBudgetBytes: number
}
