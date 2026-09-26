/** Where an encoder's bytes go: written in order, never held whole in memory (except the bounded memory sink). */
export interface ByteSink {
  write(bytes: Uint8Array): Promise<void>
  /** Flushes and returns the finished file (OPFS-backed where possible). */
  close(): Promise<Blob>
  /** Stops and deletes whatever was written. */
  abort(): Promise<void>
}

/** Everything an encoder writes besides pixels. */
export interface EncodeMeta {
  width: number
  height: number
  /** Output resolution recorded in the file (0 = none). */
  ppi: number
  bitDepth: 8 | 16
  /** JPEG quality 1–100. */
  quality?: number
  /** Exif as a TIFF stream (JPEG APP1 / PNG eXIf), or null. */
  exifTiff?: Uint8Array | null
  /** A complete APP1 segment copied from the original (JPEG → JPEG), used instead of `exifTiff`. */
  exifApp1?: Uint8Array | null
  /** Baseline TIFF text tags (ImageDescription, Copyright, Model, DateTime) for TIFF output. */
  tiffText?: Partial<Record<270 | 272 | 306 | 33432, string>>
  /** ICC profile of the pixels, or null for untagged sRGB. */
  icc?: Uint8Array | null
}

/** A row-streaming image encoder: `begin`, then `writeRows` top to bottom, then `finish` (or `abort`). */
export interface StreamingEncoder {
  begin(meta: EncodeMeta): Promise<void>
  /**
   * Encodes the next rows: RGBA, 8-bit (`Uint8Array`) or 16-bit (`Uint16Array`) per `meta.bitDepth`; alpha ignored.
   * @param rows - `rowCount × width × 4` samples.
   * @param rowCount - Number of rows.
   */
  writeRows(rows: Uint8Array | Uint16Array, rowCount: number): Promise<void>
  /** Writes the trailer and closes the sink. */
  finish(): Promise<Blob>
  /** Discards everything; the sink's partial file is deleted. */
  abort(): Promise<void>
}
