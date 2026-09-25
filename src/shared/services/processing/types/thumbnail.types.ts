import type { ImageRecord } from "@/shared/entities/image-record/index"

// -- Lazy, visible-only, idle-drained queue ----------------------------------
export interface Job {
  image: ImageRecord
  refs: number
}
