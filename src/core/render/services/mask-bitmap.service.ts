import { storage } from "@/core/storage/services"

/**
 * Reads a generated (AI) mask's grayscale bitmap from project storage.
 * @param bitmapRef - The mask bitmap's stored name.
 * @param projectId - The project it belongs to.
 * @returns The bitmap, or null when there is no project, or the file is missing or undecodable.
 */
export async function readMaskBitmap(bitmapRef: string, projectId: string | null): Promise<ImageBitmap | null> {
  if (!projectId) return null
  const blob = await storage.readAsset(projectId, "masks", bitmapRef)
  if (!blob) return null
  try {
    return await createImageBitmap(blob)
  } catch {
    return null
  }
}
