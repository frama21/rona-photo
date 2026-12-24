import type { LinearImage } from "@/core/color/types"
import type { DecodePriority } from "@/core/codecs/decode/types"
import type { ImageRecord } from "@/core/entities/image-record"
import type { ThumbnailPort } from "./thumbnail.types"

/** What Develop renders a photo from (see `EditSourceLoader.load`). */
export interface EditSource {
  /** Display-referred sRGB: the photo, or a PV2 RAW's as-shot rendering (8-bit consumers, CPU fallback). */
  bitmap: ImageBitmap
  /** PV2 RAW: the scene-referred linear image the GPU renders from. */
  linear?: LinearImage
}

/** What Develop can start from (see `EditSourceLoader.open`). */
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

/** A matched photo's 8-bit rendering and the camera match (as a key) it was rendered with. */
export interface MatchedBitmap {
  key: string
  bitmap: Promise<ImageBitmap>
}

/** What the edit source loader needs from its owner. */
export interface EditSourceDeps {
  /** The open project, or null. */
  projectId(): string | null
  /** A photo's record as it is now in the open catalog. */
  record(id: string): ImageRecord | undefined
  /** Long edge of the previews the loader builds. */
  previewSize(): number
  /** A device that decodes one photo at a time: neighbours are then only read from the cache. */
  constrained(): boolean
  /** The photo's original file, or null when it can't be read. */
  originalBlob(image: ImageRecord): Promise<Blob | null>
  /** Records a RAW's as-shot white, learned on its first PV2 decode. */
  setAsShot(id: string, asShot: NonNullable<ImageRecord["asShot"]>): void
  /** Records whether the RAW original just decoded fell back to the camera's embedded preview. */
  setEmbeddedPreview(id: string, fromPreview: boolean): void
  /** A RAW's cached linear preview, or null. */
  loadLinear(projectId: string, image: ImageRecord): Promise<LinearImage | null>
  /** Counts a linear file just written against the cache limit. */
  trimLinear(projectId: string, imageId: string): Promise<void>
  /** Fits and stores the photo's camera look (`storePhotoLook`). */
  storeLook(image: ImageRecord, linear: LinearImage, projectId: string): Promise<boolean>
  /** The thumbnail functions, or null while there are none. */
  thumbnails(): ThumbnailPort | null
}
