/** Keeps a photo's "shown from the camera's embedded preview" flag in step with the last decode of its original. */
import { useAppStore } from "@/app/stores"

/**
 * Records whether the original just decoded fell back to the embedded JPEG; the catalog is touched only on a change.
 * @param id - The photo.
 * @param fromPreview - The decode's `fromEmbeddedPreview`.
 */
export function setEmbeddedPreview(id: string, fromPreview: boolean): void {
  const { images, updateImage } = useAppStore.getState().catalog
  const image = images.find(i => i.id === id)
  if (image && !!image.fromEmbeddedPreview !== fromPreview)
    updateImage(id, { fromEmbeddedPreview: fromPreview || undefined })
}
