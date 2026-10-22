import type { ImageRecord } from "@/shared/entities/image-record"
import type { LinearImage } from "@/core/color/types/raw-color.types"
import { storage } from "@/core/storage/services/storage.service"
import { decodeLinearCache } from "@/core/color/helpers/linear-image.helper"
import { useAppStore } from "@/app/stores"
import { linearPreviewAssetName } from "./preview-asset.service"
import { LINEAR_PREVIEW_SUFFIX } from "@/shared/services/processing/constants/preview-asset.constant"
import { LINEAR_CACHE_MAX, LINEAR_LRU_KEY } from "@/shared/services/processing/constants/preview-loader.constant"

/**
 * A project's linear-cache order, least recently used first. Kept per browser like the cache itself; null when the
 * project has none yet (a project from before ADR-0033) or the browser refuses localStorage.
 * @param projectId - The project id.
 * @returns The ids, or null.
 */
function readOrder(projectId: string): string[] | null {
  try {
    const raw = localStorage.getItem(LINEAR_LRU_KEY + projectId)
    const ids = raw === null ? null : (JSON.parse(raw) as unknown)
    return Array.isArray(ids) ? ids.filter((id): id is string => typeof id === "string") : null
  } catch {
    return null
  }
}

/**
 * Saves a project's linear-cache order.
 * @param projectId - The project id.
 * @param ids - The ids, least recently used first.
 * @returns Whether it was saved (false: no localStorage, so nothing is ever evicted).
 */
function writeOrder(projectId: string, ids: string[]): boolean {
  try {
    localStorage.setItem(LINEAR_LRU_KEY + projectId, JSON.stringify(ids))
    return true
  } catch {
    return false
  }
}

/**
 * Deletes the least recently used linear sources beyond `LINEAR_CACHE_MAX` (ADR-0033). The first time a project is
 * seen, every RAW in it is taken as cached, in catalog order, so a project from before this keeps 20, not all.
 * Only the linear file goes: the small 8-bit preview stays, and Develop decodes the RAW again when the photo is opened.
 * @param projectId - The project id.
 * @param use - A photo whose linear source was just read or written: it becomes the most recently used.
 */
export async function trimLinearCache(projectId: string, use?: string): Promise<void> {
  let ids =
    readOrder(projectId) ??
    useAppStore
      .getState()
      .catalog.images.filter(i => i.isRaw)
      .map(i => i.id)
  if (use) ids = [...ids.filter(id => id !== use), use]
  const evicted = ids.slice(0, Math.max(0, ids.length - LINEAR_CACHE_MAX))
  if (!writeOrder(projectId, ids.slice(evicted.length))) return
  for (const id of evicted)
    await storage
      .deleteAsset(projectId, "previews", `${id}${LINEAR_PREVIEW_SUFFIX}`, "preview")
      .catch(() => undefined)
}

/**
 * A RAW's cached PV2 linear preview (the source Develop, thumbnails and previews render from), or null when absent
 * or unreadable. Its own module so the thumbnail service and the preview loader can share it without a cycle. A read
 * counts as a use for the cache limit.
 * @param projectId - The project id.
 * @param image - The photo.
 * @returns The linear image, or null.
 */
export async function loadCachedLinear(projectId: string, image: ImageRecord): Promise<LinearImage | null> {
  const blob = await storage.readAsset(projectId, "previews", linearPreviewAssetName(image), "preview")
  const linear = blob ? decodeLinearCache(await blob.arrayBuffer()) : null
  if (linear) void trimLinearCache(projectId, image.id)
  return linear
}
