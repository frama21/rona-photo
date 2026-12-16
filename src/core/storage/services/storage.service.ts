/**
 * Storage facade: OPFS primary, IndexedDB fallback (TDD §6.1).
 * All feature code goes through this module — never through the backends directly.
 */

import { OPFSClient } from "./opfs-client.service"
import { idbFiles, idbKV } from "./idb-client.service"
import {
  DB_VERSION_KEY,
  PROJECT_DB_BACKUP_FILENAME,
  PROJECT_DB_BACKUP_FOLDER_FILENAME,
  PROJECT_DB_FILENAME,
  PROJECT_DB_FOLDER_FILENAME
} from "../constants"
import {
  atomicWriteJSONInDirectory,
  getFileFromPath,
  readJSONFromDirectory,
  writeFileInDirectory
} from "../helpers"
import { dropJournal } from "./edit-journal.service"
import { dropShards, readShards, writeShards } from "./project-shards.service"
import type { AssetKind, DBWrite, ShardedDBMeta, ShardFiles, ThumbSize } from "@/core/storage/types"
import { IMAGES_SHARDED_MARKER, MAX_URL_CACHE, SHARD_THRESHOLD } from "@/core/storage/constants"

const opfs = new OPFSClient()
let backend: "opfs" | "idb" = "idb"
let initialized: Promise<void> | null = null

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
 * Picks the storage backend (OPFS, else IndexedDB) once and asks the browser to keep the data.
 * @returns A promise that resolves when storage is ready.
 */
export function initStorage(): Promise<void> {
  initialized ??= (async () => {
    backend = (await opfs.initialize()) ? "opfs" : "idb"
    if (navigator.storage?.persist) {
      // Best-effort: ask the browser not to evict our data (PRD §5.5)
      navigator.storage.persist().catch(() => undefined)
    }
  })()
  return initialized
}

/**
 * Asks the browser to keep this site's data (no eviction when the disk runs low, or after weeks unused in Safari).
 * Called from a click so browsers that prompt (Firefox) can; Chrome decides silently.
 * @returns True when storage is persistent, false when refused, null when the browser has no such API.
 */
export async function requestPersistentStorage(): Promise<boolean | null> {
  if (typeof navigator === "undefined" || !navigator.storage?.persist) return null
  try {
    return (await navigator.storage.persisted()) || (await navigator.storage.persist())
  } catch {
    return false
  }
}

/**
 * The storage backend in use.
 * @returns `opfs` or `idb`.
 */
export function storageBackend(): "opfs" | "idb" {
  return backend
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

/**
 * IndexedDB key for a file path.
 * @param segments - Directory segments.
 * @param fileName - The file name.
 * @returns The key.
 */
function idbKey(segments: string[], fileName: string): string {
  return [...segments, fileName].join("/")
}

/**
 * Writes JSON text to the active backend.
 * @param segments - Directory segments.
 * @param fileName - The file name.
 * @param json - The JSON text.
 */
async function writeJSONFile(segments: string[], fileName: string, json: string): Promise<void> {
  if (backend === "opfs") await opfs.writeFile(segments, fileName, json)
  else await idbFiles.write(idbKey(segments, fileName), json)
}

/**
 * Reads JSON from the active backend, falling back to the `.bak` copy.
 * @param segments - Directory segments.
 * @param fileName - The file name.
 * @returns The parsed value, or null.
 */
async function readJSONFile<T>(segments: string[], fileName: string): Promise<T | null> {
  if (backend === "opfs") {
    const file = await opfs.readFile(segments, fileName)
    if (!file) return null
    try {
      return JSON.parse(await file.text()) as T
    } catch {
      return null
    }
  }
  const raw = await idbFiles.read(idbKey(segments, fileName))
  if (typeof raw !== "string") return null
  try {
    return JSON.parse(raw) as T
  } catch {
    return null
  }
}

/**
 * Writes a project's main database file on the active backend.
 * @param projectId - The project.
 * @param data - The JSON-serialisable database (or shard meta).
 * @returns Whether the previous version was kept as a backup.
 */
async function writeProjectDBFile(projectId: string, data: unknown): Promise<boolean> {
  if (backend === "opfs") return opfs.atomicWriteJSON([projectId], PROJECT_DB_FILENAME, data)
  await idbFiles.write(idbKey([projectId], PROJECT_DB_FILENAME), JSON.stringify(data))
  await idbKV.set(DB_VERSION_KEY + projectId, `${Date.now()}:${Math.random()}`) // no modified time to go by here
  return true // one IndexedDB put replaces the value whole or not at all
}

/**
 * The text files of a project on the active backend.
 * @param projectId - The project.
 * @returns Read, write and remove by file name.
 */
function projectFiles(projectId: string): ShardFiles {
  if (backend === "opfs")
    return {
      read: async name => (await opfs.readFile([projectId], name))?.text() ?? null,
      write: (name, text) => opfs.writeFile([projectId], name, text),
      remove: name => opfs.deleteFile([projectId], name)
    }
  return {
    read: async name => {
      const raw = await idbFiles.read(idbKey([projectId], name))
      return typeof raw === "string" ? raw : null
    },
    write: (name, text) => idbFiles.write(idbKey([projectId], name), text),
    remove: name => idbFiles.delete(idbKey([projectId], name))
  }
}

/**
 * The main database file of a project on the active backend (its index when the photos are sharded).
 * @param projectId - The project.
 * @returns The parsed file, or null.
 */
function readProjectDBFile(projectId: string): Promise<(Record<string, unknown> & Partial<ShardedDBMeta>) | null> {
  return backend === "opfs"
    ? opfs.readJSON([projectId], PROJECT_DB_FILENAME)
    : readJSONFile([projectId], PROJECT_DB_FILENAME)
}

export const storage = {
  /**
   * The OPFS folder of a project, or null on the IndexedDB fallback.
   * @param projectId - The project id.
   * @returns The folder handle.
   */
  async opfsProjectDir(projectId: string): Promise<FileSystemDirectoryHandle | null> {
    await initStorage()
    return backend === "opfs" ? opfs.projectDir(projectId) : null
  },

  // ---- Project database -------------------------------------------------
  async writeProjectDB(
    projectId: string,
    data: unknown,
    dirHandle?: FileSystemDirectoryHandle | null
  ): Promise<DBWrite> {
    await initStorage()
    const db = data as { images?: unknown[]; settings?: { mode?: string } } & Record<string, unknown>

    // Directory-mode projects persist a single `.rona-db.json` in the picked
    // folder (FR-CAT-001), not OPFS. No in-folder sharding: one file, atomic
    // main + `.bak`. OPFS-mode is unchanged.
    if (dirHandle && db.settings?.mode === "directory")
      return { backedUp: await atomicWriteJSONInDirectory(dirHandle, PROJECT_DB_FOLDER_FILENAME, data) }

    const images = Array.isArray(db.images) ? db.images : []
    const files = projectFiles(projectId)
    if (images.length <= SHARD_THRESHOLD) {
      const backedUp = await writeProjectDBFile(projectId, data)
      await dropShards(projectId, files)
      return { backedUp }
    }
    // Shards first, the index that vouches for them last.
    const shards = await writeShards(projectId, files, images, () => readProjectDBFile(projectId))
    const backedUp = await writeProjectDBFile(projectId, { ...db, ...shards.meta })
    shards.commit()
    return { backedUp: backedUp && shards.backedUp }
  },

  /**
   * Keeps the pre-migration copy of a project database (SRS-DAT-003): `.rona-db.v1.bak` in the project folder, or
   * `project-db.v1.bak.json` beside the OPFS/IndexedDB copy. An existing backup is never overwritten — the first
   * one is the oldest, and therefore the rollback point.
   */
  async backupProjectDB(
    projectId: string,
    raw: unknown,
    dirHandle?: FileSystemDirectoryHandle | null
  ): Promise<void> {
    await initStorage()
    const json = JSON.stringify(raw)
    if (dirHandle) {
      if (await readJSONFromDirectory(dirHandle, PROJECT_DB_BACKUP_FOLDER_FILENAME)) return
      await writeFileInDirectory(dirHandle, PROJECT_DB_BACKUP_FOLDER_FILENAME, json)
      return
    }
    if (await readJSONFile([projectId], PROJECT_DB_BACKUP_FILENAME)) return
    await writeJSONFile([projectId], PROJECT_DB_BACKUP_FILENAME, json)
  },

  /**
   * A stamp of the project database as it is on disk: a different one means something else wrote it meanwhile.
   * @param projectId - The project.
   * @param dirHandle - The folder of a directory-mode project.
   * @returns The stamp, or null when there is no database.
   */
  async projectDBVersion(projectId: string, dirHandle?: FileSystemDirectoryHandle | null): Promise<string | null> {
    await initStorage()
    if (!dirHandle && backend === "idb") return (await idbKV.get<string>(DB_VERSION_KEY + projectId)) ?? null
    const file = dirHandle
      ? await getFileFromPath(dirHandle, PROJECT_DB_FOLDER_FILENAME)
      : await opfs.readFile([projectId], PROJECT_DB_FILENAME)
    return file && `${file.lastModified}:${file.size}`
  },

  /**
   * Keeps a version of the project that is about to lose, as a complete database beside the real one.
   * @param projectId - The project.
   * @param data - The database.
   * @param dirHandle - The folder of a directory-mode project.
   * @param at - The time that names the file; the same time replaces the same copy.
   * @returns The file's name, or null when it could not be written.
   */
  async writeConflictCopy(
    projectId: string,
    data: unknown,
    dirHandle: FileSystemDirectoryHandle | null | undefined,
    at: Date
  ): Promise<string | null> {
    await initStorage()
    const json = JSON.stringify(data)
    const time = at.toISOString().slice(0, 19).replace(/[T:]/g, "-")
    const name = (dirHandle ? PROJECT_DB_FOLDER_FILENAME : PROJECT_DB_FILENAME).replace(
      /\.json$/,
      `.conflict-${time}.json`
    )
    try {
      if (dirHandle) {
        await writeFileInDirectory(dirHandle, name, json)
        return (await (await getFileFromPath(dirHandle, name))?.text()) === json ? name : null
      }
      const files = projectFiles(projectId)
      await files.write(name, json)
      return (await files.read(name)) === json ? name : null
    } catch {
      return null
    }
  },

  /**
   * Reads a project database. Photos no copy of which could be read are counted in `imagesMissing`: such a project
   * must not be written back, or the next save would make the loss permanent.
   */
  async readProjectDB<T>(
    projectId: string,
    dirHandle?: FileSystemDirectoryHandle | null
  ): Promise<(T & { imagesMissing?: number }) | null> {
    await initStorage()
    // Directory-mode: the in-folder file wins. The single-file form is never
    // sharded, so it can be returned directly. Falling through to OPFS/IDB
    // covers legacy directory projects not yet migrated, and OPFS-mode projects.
    if (dirHandle) {
      const inFolder = await readJSONFromDirectory<T>(dirHandle, PROJECT_DB_FOLDER_FILENAME)
      if (inFolder) return inFolder
    }
    const db = await readProjectDBFile(projectId)
    if (!db) return null
    let found: unknown = db
    if (db.images === IMAGES_SHARDED_MARKER && typeof db.imageChunks === "number") {
      const { images, missing } = await readShards(projectId, projectFiles(projectId), db as ShardedDBMeta)
      found = { ...db, images, ...(missing > 0 ? { imagesMissing: missing } : {}) }
      // What vouches for the shards is the file's business, not the project's.
      for (const key of ["imageCount", "imageChecksums"]) delete (found as Record<string, unknown>)[key]
    }
    return found as T & { imagesMissing?: number }
  },

  async listProjects(): Promise<string[]> {
    await initStorage()
    if (backend === "opfs") return opfs.listDirs([])
    const allKeys = await idbFiles.keysWithPrefix("")
    const ids = new Set<string>()
    for (const key of allKeys) {
      if (key.endsWith(`/${PROJECT_DB_FILENAME}`)) ids.add(key.split("/")[0])
    }
    return [...ids]
  },

  async deleteProject(projectId: string): Promise<void> {
    await initStorage()
    if (backend === "opfs") await opfs.deleteDir([projectId])
    else {
      await idbFiles.deleteWithPrefix(`${projectId}/`)
      await idbKV.delete(DB_VERSION_KEY + projectId)
    }
    await dropJournal(projectId)
  },

  // ---- Binary assets (thumbnails, previews, originals, mask bitmaps) ----
  async writeAsset(
    projectId: string,
    kind: AssetKind,
    fileName: string,
    blob: Blob,
    size?: ThumbSize
  ): Promise<void> {
    await initStorage()
    const segments = assetPath(projectId, kind, size)
    if (backend === "opfs") await opfs.writeFile(segments, fileName, blob)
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
    if (backend === "opfs") return opfs.readFile(segments, fileName)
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
          backend === "opfs"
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
        backend === "opfs"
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
    if (backend === "opfs") await opfs.deleteFile(segments, fileName)
    else await idbFiles.delete(idbKey(segments, fileName))
  },

  /** Retires one thumbnail generation (all display sizes) by name. */
  async deleteThumbGeneration(projectId: string, fileName: string): Promise<void> {
    await initStorage()
    const jobs: Promise<void>[] = []
    for (const size of ["sm", "md", "lg"] as const) {
      this.revokeAsset(projectId, "thumbnails", fileName, size)
      jobs.push(
        backend === "opfs"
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
    if (backend === "opfs") await opfs.deleteFile(segments, fileName)
    else await idbFiles.delete(`${projectId}/originals/${relativePath}`)
  },

  releaseUrls(): void {
    for (const url of urlCache.values()) URL.revokeObjectURL(url)
    urlCache.clear()
    pendingUrls.clear()
  },

  // ---- Small key-value state (recent projects, directory handles) -------
  kv: idbKV
}
