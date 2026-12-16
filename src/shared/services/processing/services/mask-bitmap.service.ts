import { storage } from "@/core/storage/services"
import { useAppStore } from "@/app/stores"

/**
 * Reads a generated (AI) mask's grayscale bitmap from project storage; null when missing or undecodable.
 * @param bitmapRef - The mask bitmap's stored name.
 * @param projectId - The project it belongs to (the open one by default).
 * @returns The bitmap, or null.
 */
export async function loadMaskBitmap(
  bitmapRef: string,
  projectId = useAppStore.getState().catalog.projectId
): Promise<ImageBitmap | null> {
  if (!projectId) return null
  const blob = await storage.readAsset(projectId, "masks", bitmapRef)
  if (!blob) return null
  try {
    return await createImageBitmap(blob)
  } catch {
    return null
  }
}
