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
/** Who wants to know when an asset is written, keyed like urlCache, first watched first. */
const watchers = new Map<
  string,
  { projectId: string; kind: AssetKind; fileName: string; listeners: Set<() => void> }
>()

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
 * Where a project asset lies. An original is named by its path in the project (`day/a.jpg`): a browser takes no "/" in a
 * file name, so its folders join the directory segments (the IndexedDB key reads the same either way).
 * @param projectId - The project id.
 * @param kind - The asset kind (thumbnails, originals, …).
 * @param fileName - The file name, or a relative path.
 * @param size - Optional size bucket.
 * @returns The directory segments and the file name.
 */
function assetPath(projectId: string, kind: AssetKind, fileName: string, size?: string): [string[], string] {
  const folders = fileName.split("/")
  const name = folders.pop()!
  return [[projectId, kind, ...(size ? [size] : []), ...folders], name]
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
    const [segments, name] = assetPath(projectId, kind, fileName, size)
    if (storageBackend() === "opfs") await opfs.writeFile(segments, name, blob)
    else await idbFiles.write(idbKey(segments, name), blob)
    this.revokeAsset(projectId, kind, fileName, size)
    for (const onWrite of watchers.get(idbKey(segments, name))?.listeners ?? []) onWrite()
  },

  /**
   * Calls back each time an asset is written: one that was missing may now be there, and the URL of one that was
   * rewritten is revoked.
   * @param projectId - The project id.
   * @param kind - The asset kind.
   * @param fileName - The file name.
   * @param size - The size bucket.
   * @param onWrite - Called after every write, a function of its own per watcher.
   * @returns Stops watching.
   */
  watchAsset(
    projectId: string,
    kind: AssetKind,
    fileName: string,
    size: ThumbSize,
    onWrite: () => void
  ): () => void {
    const key = idbKey(...assetPath(projectId, kind, fileName, size))
    const watched = watchers.get(key) ?? { projectId, kind, fileName, listeners: new Set() }
    watchers.set(key, watched)
    watched.listeners.add(onWrite)
    return () => {
      if (watched.listeners.delete(onWrite) && watched.listeners.size === 0) watchers.delete(key)
    }
  },

  /**
   * The files being watched, i.e. the ones on screen, first watched first.
   * @param projectId - The project id.
   * @param kind - The asset kind.
   * @returns The file names, once each whatever the sizes.
   */
  watchedAssets(projectId: string, kind: AssetKind): string[] {
    const mine = [...watchers.values()].filter(w => w.projectId === projectId && w.kind === kind)
    return [...new Set(mine.map(w => w.fileName))]
  },

  async readAsset(projectId: string, kind: AssetKind, fileName: string, size?: ThumbSize): Promise<Blob | null> {
    await initStorage()
    const [segments, name] = assetPath(projectId, kind, fileName, size)
    if (storageBackend() === "opfs") return opfs.readFile(segments, name)
    const raw = await idbFiles.read(idbKey(segments, name))
    return raw instanceof Blob ? raw : null
  },

  /** Returns a cached object URL for an asset, or null when missing. */
  async assetUrl(projectId: string, kind: AssetKind, fileName: string, size?: ThumbSize): Promise<string | null> {
    const cacheKey = idbKey(...assetPath(projectId, kind, fileName, size))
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
    const promise: Promise<string | null> = this.readAsset(projectId, kind, fileName, size)
      .then(blob => {
        // Written, revoked or released while we read: what we hold may be old, so look again.
        if (pendingUrls.get(cacheKey) !== promise) return this.assetUrl(projectId, kind, fileName, size)
        if (!blob) return null
        const url = URL.createObjectURL(blob)
        urlCache.set(cacheKey, url)
        evictUrlCache()
        return url
      })
      .finally(() => {
        if (pendingUrls.get(cacheKey) === promise) pendingUrls.delete(cacheKey)
      })
    pendingUrls.set(cacheKey, promise)
    return promise
  },

  /** Revokes and forgets a single cached object URL, and any lookup still under way (the asset changed or went). */
  revokeAsset(projectId: string, kind: AssetKind, fileName: string, size?: ThumbSize): void {
    const cacheKey = idbKey(...assetPath(projectId, kind, fileName, size))
    pendingUrls.delete(cacheKey)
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
    const [segments, name] = assetPath(projectId, kind, fileName, size)
    if (storageBackend() === "opfs") await opfs.deleteFile(segments, name)
    else await idbFiles.delete(idbKey(segments, name))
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
    const [segments, name] = assetPath(projectId, "originals", relativePath)
    if (storageBackend() === "opfs") await opfs.deleteFile(segments, name)
    else await idbFiles.delete(idbKey(segments, name))
  },

  releaseUrls(): void {
    for (const url of urlCache.values()) URL.revokeObjectURL(url)
    urlCache.clear()
    pendingUrls.clear()
  }
}
