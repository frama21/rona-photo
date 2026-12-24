import type { DisplayImage, LinearImage, RawColor } from "@/core/color/types"
import type { ExifData } from "@/core/entities/image-record"

export interface DecodeResult {
  bitmap: ImageBitmap
  width: number
  height: number
  /** Full sensor dimensions when the bitmap is a reduced RAW preview. */
  fullWidth?: number
  fullHeight?: number
  /** EXIF extracted by the RAW decoder (more reliable than exifreader for RAW). */
  exif?: ExifData
  /** RAW: the camera's embedded JPEG stands in for the RAW data, which could not be decoded here. */
  fromEmbeddedPreview?: boolean
  /** PV2 RAW: the scene-referred linear image the renderer starts from (absent on the embedded-JPEG fallback). */
  linear?: LinearImage
  /** A non-RAW file with more than 8 bits: the same pixels as `bitmap` in half floats. */
  display?: DisplayImage
  /** PV2: the file's camera colour (as-shot white, matrix, baseline), also when `linear` is absent. */
  rawColor?: RawColor
}
