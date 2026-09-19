import { storage } from "@shared/api/storage"
import { useAppStore } from "@shared/store"

/** Reads a generated (AI) mask's grayscale bitmap from project storage; null when missing or undecodable. */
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
