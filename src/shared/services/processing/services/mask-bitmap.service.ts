import { storage } from "@/core/storage/services/storage.service"
import { useAppStore } from "@/app/stores"

/**
 * Reads a generated (AI) mask's grayscale bitmap from project storage; null when missing or undecodable.
 * @param bitmapRef - The mask bitmap's stored name.
 * @returns The bitmap, or null.
 */
export async function loadMaskBitmap(bitmapRef: string): Promise<ImageBitmap | null> {
  const projectId = useAppStore.getState().catalog.projectId
  if (!projectId) return null
  const blob = await storage.readAsset(projectId, "masks", bitmapRef)
  if (!blob) return null
  try {
    return await createImageBitmap(blob)
  } catch {
    return null
  }
}
