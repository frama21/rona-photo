import type { LinearImage } from "@/core/color/types"
import type { ImageRecord } from "@/core/entities/image-record"

/** What the linear cache needs from its owner. */
export interface LinearCacheDeps {
  /** The project's photos, or null when it is not the open one: what to keep depends on its catalog. */
  imagesOf(projectId: string): readonly ImageRecord[] | null
  /** Small synchronous key-value storage for the use order and file sizes (the browser's `localStorage`); may throw. */
  kv: {
    get(key: string): string | null
    set(key: string, value: string): void
  }
}

/** The per-project disk cache of RAW linear sources. */
export interface LinearCache {
  /** Deletes linear sources while the project is over its limit; `use` is the photo just read or written. */
  trim(projectId: string, use?: string, bytes?: number): Promise<void>
  /** A RAW's cached linear preview, or null. */
  load(projectId: string, image: ImageRecord): Promise<LinearImage | null>
}
