import type { ImageRecord } from "@/shared/entities/image-record"
import { useAppStore } from "@/app/stores"
import { loadEditSource, shouldMatch, storePhotoLook } from "@/shared/services/catalog"

/**
 * Fits a RAW's camera-look match (ADR-0032) before its export job is built, so the exported settings carry the same
 * look Develop shows even when the background fit has not run yet. A failed fit never blocks the export.
 * @param image - The photo as the batch holds it.
 * @param cancelled - Whether the batch was cancelled meanwhile.
 * @returns The photo's current record, and whether its match is still missing (a warning for the user).
 */
export async function ensurePhotoMatch(
  image: ImageRecord,
  cancelled: () => boolean
): Promise<{ image: ImageRecord; missing: boolean }> {
  if (!shouldMatch(image)) return { image, missing: false }
  try {
    const source = await loadEditSource(image)
    if (source?.linear && !cancelled()) await storePhotoLook(image, source.linear)
  } catch {
    // Fitting failed: export without the match, reported by the caller.
  }
  const latest = useAppStore.getState().catalog.images.find(i => i.id === image.id) ?? image
  return { image: latest, missing: shouldMatch(latest) }
}
