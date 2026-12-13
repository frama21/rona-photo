import type { ImageRecord } from "@/shared/entities/image-record/index"

// -- Lazy, visible-only, idle-drained queue ----------------------------------
export interface Job {
  image: ImageRecord
  refs: number
  /** Wanted regardless of cells (freshness, retries): scrolling away does not drop it. */
  pinned: boolean
}

/** What the loader needs from the thumbnail service. */
export interface ThumbnailPort {
  invalidate: (image: ImageRecord) => void
  isCurrent: (image: ImageRecord) => boolean
  renderNow: (image: ImageRecord) => Promise<boolean>
}
