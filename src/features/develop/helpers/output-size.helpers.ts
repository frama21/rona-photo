import { NO_SIZE } from "../constants/output-size.constants"

/**
 * The size to lay the viewer out with: the one the renderer reported, but only when it belongs to the photo now open.
 * The first frame of the next photo resizes the canvas buffer before React commits the new size, so the previous
 * photo's size must never be used for it (it stretched the new image until the commit).
 * @param reported - The renderer's last reported size and the photo it was for.
 * @param imageId - The photo now open, or null.
 * @returns The size, or zero while none has been reported for this photo.
 */
export function sizeForImage<T extends { width: number; height: number; id: string | null }>(
  reported: T,
  imageId: string | null
): T | typeof NO_SIZE {
  return reported.id === imageId ? reported : NO_SIZE
}
