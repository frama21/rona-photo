import type { LinearImage } from "@/core/color/types/raw-color.types"

/** What Develop renders a photo from (see `loadEditSource`). */
export interface EditSource {
  /** Display-referred sRGB: the photo, or a PV2 RAW's as-shot rendering (8-bit consumers, CPU fallback). */
  bitmap: ImageBitmap
  /** PV2 RAW: the scene-referred linear image the GPU renders from. */
  linear?: LinearImage
}

/** What Develop can start from (see `openEditSource`). */
export interface OpenedSource {
  /** PV2 RAW: the linear image the GPU renders from. */
  linear: LinearImage | null
  /** The 8-bit rendering, when it is already available; null while a linear-first open is still building it. */
  bitmap: ImageBitmap | null
  /**
   * True while `bitmap` is only the camera's embedded-JPEG preview of a RAW that is still being decoded: editable, but
   * not the RAW's own pixels. `complete` then resolves with the real (PV2) source to swap in.
   */
  preview?: boolean
  /** Resolves with the full edit source (8-bit rendering built and cached); null when it can't be built. */
  complete: Promise<EditSource | null>
}
