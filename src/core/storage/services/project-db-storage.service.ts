/**
 * The project database half of the storage facade: a single file, or an index over photo shards, on the active
 * backend or in the project folder.
 */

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
import { idbKey, initStorage, opfs, storageBackend } from "./storage-backend.service"
import type { DBWrite, ShardedDBMeta, ShardFiles } from "@/core/storage/types"
import { IMAGES_SHARDED_MARKER, SHARD_THRESHOLD } from "@/core/storage/constants"

/**
 * Writes JSON text to the active backend.
 * @param segments - Directory segments.
 * @param fileName - The file name.
 * @param json - The JSON text.
 */
async function writeJSONFile(segments: string[], fileName: string, json: string): Promise<void> {
  if (storageBackend() === "opfs") await opfs.writeFile(segments, fileName, json)
  else await idbFiles.write(idbKey(segments, fileName), json)
}

/**
 * Reads JSON from the active backend, falling back to the `.bak` copy.
 * @param segments - Directory segments.
 * @param fileName - The file name.
 * @returns The parsed value, or null.
 */
async function readJSONFile<T>(segments: string[], fileName: string): Promise<T | null> {
  if (storageBackend() === "opfs") {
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
  if (storageBackend() === "opfs") return opfs.atomicWriteJSON([projectId], PROJECT_DB_FILENAME, data)
  await idbFiles.write(idbKey([projectId], PROJECT_DB_FILENAME), JSON.stringify(data))
  await idbKV.set(DB_VERSION_KEY + projectId, `${Date.now()}:${Math.random()}`) // NOSONAR: a change token, not a secret; no modified time to go by here
  return true // one IndexedDB put replaces the value whole or not at all
}

/**
 * The text files of a project on the active backend.
 * @param projectId - The project.
 * @returns Read, write and remove by file name.
 */
function projectFiles(projectId: string): ShardFiles {
  if (storageBackend() === "opfs")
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
  return storageBackend() === "opfs"
    ? opfs.readJSON([projectId], PROJECT_DB_FILENAME)
    : readJSONFile([projectId], PROJECT_DB_FILENAME)
}

export const projectDbStorage = {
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
    if (!dirHandle && storageBackend() === "idb")
      return (await idbKV.get<string>(DB_VERSION_KEY + projectId)) ?? null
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
    if (storageBackend() === "opfs") return opfs.listDirs([])
    const allKeys = await idbFiles.keysWithPrefix("")
    const ids = new Set<string>()
    for (const key of allKeys) {
      if (key.endsWith(`/${PROJECT_DB_FILENAME}`)) ids.add(key.split("/")[0])
    }
    return [...ids]
  },

  async deleteProject(projectId: string): Promise<void> {
    await initStorage()
    if (storageBackend() === "opfs") await opfs.deleteDir([projectId])
    else {
      await idbFiles.deleteWithPrefix(`${projectId}/`)
      await idbKV.delete(DB_VERSION_KEY + projectId)
    }
    await dropJournal(projectId)
  }
}
