import { storage } from "@/core/storage/services/storage.service"
import type { ImageRecord } from "@/shared/entities/image-record"
import { useAppStore } from "@/app/stores"

/**
 * Whether a photo has a PV2 linear source (a RAW RONA decodes itself), which Develop can start from on the GPU.
 * @param image - The photo.
 * @returns True for a decodable, non-enhanced RAW.
 */
export function hasLinearSource(image: ImageRecord): boolean {
  return image.isRaw && !image.enhanced && !image.unsupported
}

/**
 * The preview import stored for a RAW (its embedded JPEG, or a half-size render when it had none), as a bitmap, when
 * it can stand in for the photo while the real decode runs: its shape must match the photo's, else a crop or a
 * retouch spot drawn on it would land somewhere else on the decoded image.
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
