import type { PhotoLook } from "@/core/entities/edit-settings"
import type { ImageRecord } from "@/core/entities/image-record"

/** What storing a photo's camera look needs from its owner. */
export interface PhotoLookIo {
  /** The open project, or null. */
  projectId(): string | null
  /** Whether the editor owns the photo's settings right now: a record changed under it would be written over. */
  openInDevelop(image: ImageRecord): boolean
  /** Applies the fit to the photo's latest record (`applyPhotoLook`); true when it changed. */
  apply(imageId: string, look: PhotoLook | null): boolean
}
