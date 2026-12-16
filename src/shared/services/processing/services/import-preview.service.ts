import type { ImageRecord } from "@/core/entities/image-record"
import { hasLinearSource, readImportPreview } from "@/core/render"
import { useAppStore } from "@/app/stores"

export { hasLinearSource } from "@/core/render"
export { readImportPreview } from "@/core/render"

/**
 * The preview import stored for a RAW (its camera preview), for the colour match of a photo that opens from a cached
 * linear source. The caller closes the bitmap.
 * @param image - The photo.
 * @returns The bitmap, or null when there is none or it does not fit the photo.
 */
export async function loadImportPreview(image: ImageRecord): Promise<ImageBitmap | null> {
  const projectId = useAppStore.getState().catalog.projectId
  return projectId && hasLinearSource(image) ? readImportPreview(projectId, image) : null
}
