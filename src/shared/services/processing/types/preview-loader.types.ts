import type { LinearImage } from "@/core/color/types/raw-color.types"

/** What Develop renders a photo from (see `loadEditSource`). */
export interface EditSource {
  /** Display-referred sRGB: the photo, or a PV2 RAW's as-shot rendering (8-bit consumers, CPU fallback). */
  bitmap: ImageBitmap
  /** PV2 RAW: the scene-referred linear image the GPU renders from. */
  linear?: LinearImage
}
