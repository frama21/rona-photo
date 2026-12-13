import type { LinearImage } from "@/core/color/types"
import type { DecodePriority } from "@/core/codecs/decode/types"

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
   * True while `bitmap` is only the camera's embedded-JPEG preview of a RAW that is still being decoded: view-only
   * (ADR-0050), not the RAW's own pixels. `interim` then resolves with the editable half-size source, and `complete`
   * with the final one.
   */
  preview?: boolean
  /**
   * With `preview`: resolves with the half-size linear image (the same PV2 maths as the final source, so editing on it
   * shows no colour or tone jump); null when it can't be built (the photo then stays view-only until `complete`).
   */
  interim?: Promise<LinearImage | null>
  /** Resolves with the full (AHD) edit source (8-bit rendering built and cached); null when it can't be built. */
  complete: Promise<EditSource | null>
}

/** A load in progress: its result, how many callers wait for it, how to stop it, and how urgent it is. */
export interface Inflight<T> {
  promise: Promise<T>
  users: number
  abort: AbortController
  priority: DecodePriority
}
