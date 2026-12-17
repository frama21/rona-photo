import type { LinearImage } from "@/core/color/types"
import type { ImageRecord } from "@/core/entities/image-record"
import type { GpuPreference } from "./renderer.types"

// -- Lazy, visible-only, idle-drained queue ----------------------------------
export interface Job {
  image: ImageRecord
  refs: number
  /** Wanted regardless of cells (freshness, retries): scrolling away does not drop it. */
  pinned: boolean
}

/** What the loader needs from the thumbnail queue. */
export interface ThumbnailPort {
  invalidate: (image: ImageRecord) => void
  isCurrent: (image: ImageRecord) => boolean
  renderNow: (image: ImageRecord) => Promise<boolean>
}

/** What the thumbnail queue needs from its owner. */
export interface ThumbnailQueueDeps {
  /** The open project, or null. */
  projectId(): string | null
  /** A photo's record as it is now in the open catalog. */
  record(id: string): ImageRecord | undefined
  /** The signature of a photo's thumbnail generation on disk; undefined when it only has its import thumbnail. */
  generation(id: string): string | undefined
  /** Records the generation just written. */
  setGeneration(id: string, sig: string): void
  /** Backend preference of the offscreen renderer. */
  gpuPreference(): GpuPreference
  /** Whether work runs that thumbnails must not compete with. */
  busy(): boolean
  /** A device that decodes one photo at a time: a RAW is then decoded again only for a photo on screen. */
  constrained(): boolean
  /** A RAW's cached linear preview, or null. */
  loadLinear(projectId: string, image: ImageRecord): Promise<LinearImage | null>
  /** Fits and stores the photo's camera look (`storePhotoLook`). */
  storeLook(image: ImageRecord, linear: LinearImage, projectId: string): Promise<boolean>
  /** Builds an evicted RAW's linear source again and renders its thumbnail (`EditSourceLoader.warm`). */
  warm(image: ImageRecord): Promise<boolean>
}
