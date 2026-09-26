import type { ImageRecord } from "@/shared/entities/image-record"
import type { LinearImage } from "@/core/color/types/raw-color.types"
import { storage } from "@/core/storage/services/storage.service"
import { decodeLinearCache } from "@/core/color/helpers/linear-image.helper"
import { linearPreviewAssetName } from "./preview-asset.service"

/**
 * A RAW's cached PV2 linear preview (the source Develop, thumbnails and previews render from), or null when absent
 * or unreadable. Its own module so the thumbnail service and the preview loader can share it without a cycle.
 * @param projectId - The project id.
 * @param image - The photo.
 * @returns The linear image, or null.
 */
export async function loadCachedLinear(projectId: string, image: ImageRecord): Promise<LinearImage | null> {
  const blob = await storage.readAsset(projectId, "previews", linearPreviewAssetName(image), "preview")
  return blob ? decodeLinearCache(await blob.arrayBuffer()) : null
}
