/**
 * The app's linear cache: core's `createLinearCache` (core/render) over the catalog store and `localStorage`. Its own
 * module so the thumbnail service and the preview loader can share it without a cycle.
 */
import type { LinearImage } from "@/core/color/types"
import type { ImageRecord } from "@/core/entities/image-record"
import { createLinearCache } from "@/core/render/services"
import { useAppStore } from "@/app/stores"

export { linearCacheBudget } from "@/core/render/services"

const cache = createLinearCache({
  imagesOf: projectId => {
    const catalog = useAppStore.getState().catalog
    return catalog.projectId === projectId ? catalog.images : null
  },
  kv: {
    get: key => localStorage.getItem(key),
    set: (key, value) => localStorage.setItem(key, value)
  }
})

/**
 * Keeps a project's linear cache within its limit (`LinearCache.trim`).
 * @param projectId - The project id.
 * @param use - A photo whose linear source was just read or written.
 * @param bytes - The size of that photo's file, when known.
 * @returns When done.
 */
export function trimLinearCache(projectId: string, use?: string, bytes?: number): Promise<void> {
  return cache.trim(projectId, use, bytes)
}

/**
 * A RAW's cached PV2 linear preview (`LinearCache.load`).
 * @param projectId - The project id.
 * @param image - The photo.
 * @returns The linear image, or null.
 */
export function loadCachedLinear(projectId: string, image: ImageRecord): Promise<LinearImage | null> {
  return cache.load(projectId, image)
}
