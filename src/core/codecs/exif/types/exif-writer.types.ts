import type { ExifData, EditableMetadata } from "@/shared/entities/image-record/index"

export type ExifWriteMode = "all" | "copyright"

export interface ExifWriteSource {
  exif: ExifData
  metadata: EditableMetadata
  mode: ExifWriteMode
  /** GPS is written only when this is true, and only in "all" mode (SRS-NFR-017: default omits location). */
  includeLocation: boolean
  /** Final output pixel size, written as Exif PixelXDimension/PixelYDimension. */
  width?: number
  height?: number
}

// -- TIFF field encoders ------------------------------------------------------
// TIFF value types: 1 BYTE, 2 ASCII, 3 SHORT, 4 LONG, 5 RATIONAL, 7 UNDEFINED.

export interface RawField {
  tag: number
  type: 1 | 2 | 3 | 4 | 5 | 7
  count: number
  payload: Uint8Array
}
