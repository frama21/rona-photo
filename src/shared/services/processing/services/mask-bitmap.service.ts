import { readMaskBitmap } from "@/core/render/services"
import { useAppStore } from "@/app/stores"

/**
 * Reads a generated (AI) mask's grayscale bitmap from project storage; null when missing or undecodable.
 * @param bitmapRef - The mask bitmap's stored name.
 * @param projectId - The project it belongs to (the open one by default).
 * @returns The bitmap, or null.
 */
export function loadMaskBitmap(
  bitmapRef: string,
  projectId = useAppStore.getState().catalog.projectId
): Promise<ImageBitmap | null> {
  return readMaskBitmap(bitmapRef, projectId)
}
