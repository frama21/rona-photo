import type { ExifData } from "@/shared/entities/image-record/index"

export interface DecodeResult {
  bitmap: ImageBitmap
  width: number
  height: number
  /** Full sensor dimensions when the bitmap is a reduced RAW preview. */
  fullWidth?: number
  fullHeight?: number
  /** EXIF extracted by the RAW decoder (more reliable than exifreader for RAW). */
  exif?: ExifData
}
