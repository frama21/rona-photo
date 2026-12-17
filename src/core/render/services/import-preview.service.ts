import { storage } from "@/core/storage/services"
import type { ImageRecord } from "@/core/entities/image-record"

/**
 * The preview import stored for a RAW (its embedded JPEG, or a half-size render when it had none), as a bitmap, when
 * it can stand in for the photo while the real decode runs: its shape must match the photo's, else a crop or a
 * retouch spot drawn on it would land somewhere else on the decoded image. The caller closes the bitmap.
 * @param projectId - The project id.
 * @param image - The photo.
 * @returns The bitmap, or null when there is none or it does not fit the photo.
 */
export async function readImportPreview(projectId: string, image: ImageRecord): Promise<ImageBitmap | null> {
  const blob = await storage.readAsset(projectId, "previews", `${image.id}.jpg`, "preview").catch(() => null)
  if (!blob) return null
  const bitmap = await createImageBitmap(blob).catch(() => null)
  if (!bitmap) return null
  const { width, height } = image.dimensions
  const sameShape = width > 0 && height > 0 && Math.abs(bitmap.width / bitmap.height / (width / height) - 1) < 0.01
  if (sameShape) return bitmap
  bitmap.close()
  return null
}
