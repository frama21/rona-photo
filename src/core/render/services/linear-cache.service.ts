/** The per-project disk cache of RAW linear sources, held within its limit (ADR-0033, ADR-0050). */
import type { ImageRecord } from "@/core/entities/image-record"
import type { LinearImage } from "@/core/color/types"
import { serialQueue } from "@/core/helpers"
import { storage } from "@/core/storage/services"
import { decodeLinearCacheOffThread } from "@/core/codecs/decode/services"
import { linearPreviewAssetName } from "../helpers"
import type { LinearCache, LinearCacheDeps } from "@/core/render/types"
import {
  LINEAR_CACHE_MAX,
  LINEAR_CACHE_MAX_BYTES,
  LINEAR_CACHE_QUOTA_SHARE,
  LINEAR_CACHE_UNKNOWN_BYTES,
  LINEAR_LRU_KEY,
  LINEAR_PREVIEW_SUFFIX,
  LINEAR_SIZE_KEY
} from "@/core/render/constants"

/**
 * What the linear cache may take on disk: the smaller of `LINEAR_CACHE_MAX_BYTES` and a tenth of the browser's storage
 * quota (ADR-0050).
 * @returns The budget in bytes, or null when the browser does not report a quota (the count limit applies).
 */
export async function linearCacheBudget(): Promise<number | null> {
  try {
    const { quota } = (await navigator.storage.estimate()) as { quota?: number }
    return quota ? Math.min(LINEAR_CACHE_MAX_BYTES, quota * LINEAR_CACHE_QUOTA_SHARE) : null
  } catch {
    return null
  }
}

/**
 * Creates the linear cache over the owner's catalog and key-value storage.
 * @param deps - The project's photos and the storage for the order and sizes.
 * @returns The cache.
 */
export function createLinearCache(deps: LinearCacheDeps): LinearCache {
  /** One trim at a time: each reads the order, waits for the quota and writes the order back. */
  const trims = serialQueue()

  /**
   * A project's linear-cache order, least recently used first. Kept per browser like the cache itself; null when the
   * project has none yet (a project from before ADR-0033) or the browser refuses the storage.
   * @param projectId - The project id.
   * @returns The ids, or null.
   */
  function readOrder(projectId: string): string[] | null {
    try {
      const raw = deps.kv.get(LINEAR_LRU_KEY + projectId)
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
   * @returns Whether it was saved (false: no storage, so nothing is ever evicted).
   */
  function writeOrder(projectId: string, ids: string[]): boolean {
    try {
      deps.kv.set(LINEAR_LRU_KEY + projectId, JSON.stringify(ids))
      return true
    } catch {
      return false
    }
  }

  /**
   * A project's recorded linear-cache file sizes in bytes (empty when none or the storage is refused).
   * @param projectId - The project id.
   * @returns Bytes by photo id.
   */
  function readSizes(projectId: string): Record<string, number> {
    try {
      const sizes = JSON.parse(deps.kv.get(LINEAR_SIZE_KEY + projectId) ?? "{}") as unknown
      return sizes && typeof sizes === "object" ? (sizes as Record<string, number>) : {}
    } catch {
      return {}
    }
  }

  /**
   * One turn of `trim`.
   * @param projectId - The project id.
   * @param use - The photo just read or written.
   * @param bytes - The size of that photo's file, when known.
   */
  async function trimNow(projectId: string, use?: string, bytes?: number): Promise<void> {
    const images = deps.imagesOf(projectId)
    if (!images) return
    let ids = readOrder(projectId) ?? images.filter(i => i.isRaw).map(i => i.id)
    if (use) ids = [...ids.filter(id => id !== use), use]
    const sizes = readSizes(projectId)
    if (use && bytes) sizes[use] = bytes
    /** @param id - A photo id. @returns Its file size, known or assumed. */
    const sizeOf = (id: string): number => sizes[id] ?? LINEAR_CACHE_UNKNOWN_BYTES
    const edited = new Set(images.filter(i => i.processed).map(i => i.id))
    const budget = await linearCacheBudget()
    let count = ids.length
    let total = ids.reduce((sum, id) => sum + sizeOf(id), 0)
    /** @returns Whether the cache is still over its limit. */
    const over = (): boolean => (budget === null ? count > LINEAR_CACHE_MAX : total > budget)
    const candidates = [...ids.filter(id => !edited.has(id)), ...ids.filter(id => edited.has(id))]
    const evicted = new Set<string>()
    for (const id of candidates) {
      if (!over()) break
      if (id === use) continue
      evicted.add(id)
      count--
      total -= sizeOf(id)
    }
    const kept = ids.filter(id => !evicted.has(id))
    for (const id of evicted) delete sizes[id]
    if (!writeOrder(projectId, kept)) return
    try {
      deps.kv.set(LINEAR_SIZE_KEY + projectId, JSON.stringify(sizes))
    } catch {
      // sizes are an estimate aid only
    }
    for (const id of evicted)
      await storage
        .deleteAsset(projectId, "previews", `${id}${LINEAR_PREVIEW_SUFFIX}`, "preview")
        .catch(() => undefined)
  }

  /**
   * Deletes linear sources while the cache is over its byte budget (`linearCacheBudget`; without a quota, over
   * `LINEAR_CACHE_MAX` files): photos without edits first, then edited ones, the least recently used first in each
   * group (ADR-0050). The first time a project is seen, every RAW in it is taken as cached, in catalog order. Only the
   * linear file goes: the small 8-bit preview stays, and Develop decodes the RAW again when the photo is opened. Does
   * nothing for a project that is no longer open: what to keep depends on its catalog.
   * @param projectId - The project id.
   * @param use - A photo whose linear source was just read or written: it becomes the most recently used, and stays.
   * @param bytes - The size of that photo's file, when known.
   * @returns When done, after the trims asked for before it.
   */
  function trim(projectId: string, use?: string, bytes?: number): Promise<void> {
    return trims(() => trimNow(projectId, use, bytes))
  }

  /**
   * A RAW's cached PV2 linear preview (the source Develop, thumbnails and previews render from), or null when absent
   * or unreadable. A read counts as a use for the cache limit.
   * @param projectId - The project id.
   * @param image - The photo.
   * @returns The linear image, or null.
   */
  async function load(projectId: string, image: ImageRecord): Promise<LinearImage | null> {
    const blob = await storage.readAsset(projectId, "previews", linearPreviewAssetName(image), "preview")
    const linear = blob ? await decodeLinearCacheOffThread(await blob.arrayBuffer()) : null
    if (linear && blob) void trim(projectId, image.id, blob.size)
    return linear
  }

  return { trim, load }
}
