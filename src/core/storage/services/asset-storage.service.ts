/**
 * The binary assets half of the storage facade (thumbnails, previews, originals, mask bitmaps), with the object URLs
 * handed out for them.
 */

import { idbFiles } from "./idb-client.service"
import { idbKey, initStorage, opfs, storageBackend } from "./storage-backend.service"
import type { AssetKind, ThumbSize } from "@/core/storage/types"
import { MAX_URL_CACHE } from "@/core/storage/constants"

/** Object URL cache so repeated lookups don't leak/duplicate blobs. */
const urlCache = new Map<string, string>()
/** In-flight assetUrl resolutions, keyed like urlCache, to dedup concurrent reads. */
const pendingUrls = new Map<string, Promise<string | null>>()

/** Drops the least-recently-used URLs once the cache exceeds MAX_URL_CACHE. */
function evictUrlCache(): void {
  while (urlCache.size > MAX_URL_CACHE) {
    const oldest = urlCache.keys().next().value
    if (oldest === undefined) break
    const stale = urlCache.get(oldest)
    if (stale) URL.revokeObjectURL(stale)
    urlCache.delete(oldest)
  }
}

/**
 * Directory segments for a project asset.
 * @param projectId - The project id.
 * @param kind - The asset kind (thumbnails, originals, …).
 * @param size - Optional size bucket.
 * @returns The path segments.
 */
function assetPath(projectId: string, kind: AssetKind, size?: string): string[] {
  return size ? [projectId, kind, size] : [projectId, kind]
}

export const assetStorage = {
  async writeAsset(
    projectId: string,
    kind: AssetKind,
    fileName: string,
    blob: Blob,
    size?: ThumbSize
  ): Promise<void> {
    await initStorage()
    const segments = assetPath(projectId, kind, size)
    if (storageBackend() === "opfs") await opfs.writeFile(segments, fileName, blob)
    else await idbFiles.write(idbKey(segments, fileName), blob)
    const cacheKey = idbKey(segments, fileName)
    const cached = urlCache.get(cacheKey)
    if (cached) {
      URL.revokeObjectURL(cached)
      urlCache.delete(cacheKey)
    }
  },

  async readAsset(projectId: string, kind: AssetKind, fileName: string, size?: ThumbSize): Promise<Blob | null> {
    await initStorage()
    const segments = assetPath(projectId, kind, size)
    if (storageBackend() === "opfs") return opfs.readFile(segments, fileName)
    const raw = await idbFiles.read(idbKey(segments, fileName))
    return raw instanceof Blob ? raw : null
  },

  /** Returns a cached object URL for an asset, or null when missing. */
  async assetUrl(projectId: string, kind: AssetKind, fileName: string, size?: ThumbSize): Promise<string | null> {
    const cacheKey = idbKey(assetPath(projectId, kind, size), fileName)
    const cached = urlCache.get(cacheKey)
    if (cached) {
      // Refresh LRU recency: re-insertion moves the key to the newest position.
      urlCache.delete(cacheKey)
      urlCache.set(cacheKey, cached)
      return cached
    }
    // Dedup concurrent resolves of the SAME asset — the grid mounts ~44 cells
    // at once; without this each mints and orphans its own blob URL.
    const inFlight = pendingUrls.get(cacheKey)
    if (inFlight) return inFlight
    const promise = (async () => {
      const blob = await this.readAsset(projectId, kind, fileName, size)
      if (!blob) return null
      // A concurrent caller may have resolved first while we awaited.
      const existing = urlCache.get(cacheKey)
      if (existing) return existing
      const url = URL.createObjectURL(blob)
      urlCache.set(cacheKey, url)
      evictUrlCache()
      return url
    })().finally(() => pendingUrls.delete(cacheKey))
    pendingUrls.set(cacheKey, promise)
    return promise
  },

  /** Revokes and forgets a single cached object URL (for retiring a thumbnail). */
  revokeAsset(projectId: string, kind: AssetKind, fileName: string, size?: ThumbSize): void {
    const cacheKey = idbKey(assetPath(projectId, kind, size), fileName)
    const url = urlCache.get(cacheKey)
    if (url) {
      URL.revokeObjectURL(url)
      urlCache.delete(cacheKey)
    }
  },

  /**
   * Deletes every asset belonging to an image. `thumbGenerations` names the
   * content-addressed thumbnail files beyond the legacy `${id}.jpg` (the
   * regenerator versions filenames per edit, so a stale one must be named to
   * be found — OPFS has no cheap directory listing). urlCache is purged for
   * each path, or a re-import at the same key would resurrect the old pixels.
   */
  async deleteAssetsFor(projectId: string, imageId: string, thumbGenerations: string[] = []): Promise<void> {
    await initStorage()
    const jobs: Promise<void>[] = []
    const thumbFiles = [`${imageId}.jpg`, ...thumbGenerations]
    for (const size of ["sm", "md", "lg"] as const) {
      for (const file of thumbFiles) {
        this.revokeAsset(projectId, "thumbnails", file, size)
        jobs.push(
          storageBackend() === "opfs"
            ? opfs.deleteFile([projectId, "thumbnails", size], file)
            : idbFiles.delete(`${projectId}/thumbnails/${size}/${file}`)
        )
      }
    }
    // RAW photos cache a second preview rendered from the demosaic and (PV2) its linear source (see
    // preview-loader); missing them here leaks multi-megabyte files per RAW. "-demosaic" is the pre-PV2 name.
    for (const name of [`${imageId}.jpg`, `${imageId}-demosaic.jpg`, `${imageId}-pv2.jpg`, `${imageId}-pv2.lin`]) {
      this.revokeAsset(projectId, "previews", name, "preview")
      jobs.push(
        storageBackend() === "opfs"
          ? opfs.deleteFile([projectId, "previews", "preview"], name)
          : idbFiles.delete(`${projectId}/previews/preview/${name}`)
      )
    }
    await Promise.all(jobs)
  },

  /** Deletes one asset (a missing one is not an error). */
  async deleteAsset(projectId: string, kind: AssetKind, fileName: string, size?: ThumbSize): Promise<void> {
    await initStorage()
    this.revokeAsset(projectId, kind, fileName, size)
    const segments = assetPath(projectId, kind, size)
    if (storageBackend() === "opfs") await opfs.deleteFile(segments, fileName)
    else await idbFiles.delete(idbKey(segments, fileName))
  },

  /** Retires one thumbnail generation (all display sizes) by name. */
  async deleteThumbGeneration(projectId: string, fileName: string): Promise<void> {
    await initStorage()
    const jobs: Promise<void>[] = []
    for (const size of ["sm", "md", "lg"] as const) {
      this.revokeAsset(projectId, "thumbnails", fileName, size)
      jobs.push(
        storageBackend() === "opfs"
          ? opfs.deleteFile([projectId, "thumbnails", size], fileName)
          : idbFiles.delete(`${projectId}/thumbnails/${size}/${fileName}`)
      )
    }
    await Promise.all(jobs)
  },

  /**
   * Removes an OPFS-mode project's copy of an original. Originals are keyed by
   * relative path (not image id), so they cannot be cleaned up by id alone.
   */
  async deleteOriginal(projectId: string, relativePath: string): Promise<void> {
    await initStorage()
    const segments = [projectId, "originals", ...relativePath.split("/").slice(0, -1)]
    const fileName = relativePath.split("/").pop() ?? relativePath
    if (storageBackend() === "opfs") await opfs.deleteFile(segments, fileName)
    else await idbFiles.delete(`${projectId}/originals/${relativePath}`)
  },

  releaseUrls(): void {
    for (const url of urlCache.values()) URL.revokeObjectURL(url)
    urlCache.clear()
    pendingUrls.clear()
  }
}
