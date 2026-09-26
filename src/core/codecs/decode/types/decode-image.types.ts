import type { LinearImage, RawColor } from "@/core/color/types/raw-color.types"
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
  /** PV2 RAW: the scene-referred linear image the renderer starts from (absent on the embedded-JPEG fallback). */
  linear?: LinearImage
  /** PV2: the file's camera colour (as-shot white, matrix, baseline), also when `linear` is absent. */
  rawColor?: RawColor
}
