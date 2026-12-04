import type { ImageRecord } from "@/shared/entities/image-record/index"

// -- Lazy, visible-only, idle-drained queue ----------------------------------
export interface Job {
  image: ImageRecord
  refs: number
  /** Wanted regardless of cells (freshness, retries): scrolling away does not drop it. */
  pinned: boolean
}
