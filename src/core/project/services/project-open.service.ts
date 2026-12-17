/**
 * Reading a project's database to open it, and what is kept or looked up before the app may load it (ADR-0027). The
 * in-folder database is the source of truth; an existing one that cannot be read is never replaced.
 */
import type { ImageRecord } from "@/core/entities/image-record"
import type { ProjectDB } from "@/core/entities/project-db"
import {
  getFileFromPath,
  readJSONFromDirectoryStatus,
  withProjectLock,
  writeFileInDirectory
} from "@/core/storage/helpers"
import { journalMark, settleJournal, storage, takeJournal } from "@/core/storage/services"
import { PROJECT_DB_FOLDER_FILENAME } from "@/core/storage/constants"
import { FOREIGN_BACKUP_SUFFIX } from "../constants"
import { applyReplay, isEmpty, planReplay } from "../helpers"
import type { EditChange, Replay } from "../types"

/**
 * Reads a folder's database: once to learn the project's id, then again with that project's lock, since another tab may
 * be writing it.
 * @param handle - The project folder.
 * @returns The stamp taken before the read (null without a readable database), and what the read found.
 */
export async function readFolderProject(handle: FileSystemDirectoryHandle) {
  const known = await readJSONFromDirectoryStatus<ProjectDB>(handle, PROJECT_DB_FOLDER_FILENAME)
  if (known.status !== "ok") return [null, known] as const
  return withProjectLock(known.data.id, async () => {
    const version = await storage.projectDBVersion(known.data.id, handle)
    return [version, await readJSONFromDirectoryStatus<ProjectDB>(handle, PROJECT_DB_FOLDER_FILENAME)] as const
  })
}

/**
 * Reads a project's database under its lock.
 * @param projectId - The project.
 * @param handle - The project folder, or null for browser storage.
 * @returns The stamp taken before the read, and the database (null when there is none).
 */
export function readProjectLocked(projectId: string, handle: FileSystemDirectoryHandle | null) {
  return withProjectLock(projectId, async () => {
    const version = await storage.projectDBVersion(projectId, handle)
    return [version, await storage.readProjectDB<ProjectDB>(projectId, handle)] as const
  })
}

/**
 * Keeps a one-time copy of a database that another device wrote, the first time this device opens it for writing
 * (ADR-0027). An existing copy is never overwritten: the first one is the untouched original.
 * @param handle - The project folder.
 * @param raw - The database exactly as read.
 */
export async function keepForeignCopy(handle: FileSystemDirectoryHandle, raw: unknown): Promise<void> {
  const name = `${PROJECT_DB_FOLDER_FILENAME}${FOREIGN_BACKUP_SUFFIX}`
  if (await getFileFromPath(handle, name)) return
  await writeFileInDirectory(handle, name, JSON.stringify(raw)).catch(() => false)
}

/**
 * Re-attaches a directory project's folder: seeds a missing in-folder DB and flags photos gone from disk; with no
 * folder every photo is flagged missing (read-only from previews).
 * @param projectId - The project id.
 * @param db - The loaded database (images mutated).
 * @param handle - The reconnected folder, or null when unreachable.
 * @param readOnly - Whether the project opens read-only.
 */
export async function markMissingPhotos(
  projectId: string,
  db: ProjectDB,
  handle: FileSystemDirectoryHandle | null,
  readOnly: boolean
): Promise<void> {
  if (!handle) {
    // Folder unreachable — open read-only from previews
    for (const img of db.images) img.missing = true
    return
  }
  // Migrate-on-open: a legacy directory project's DB lived only in OPFS.
  // If the folder has no `.rona-db.json` yet, seed it (keeping the OPFS
  // copy as a safety net until the next save overwrites it in-folder).
  // Only when nothing is there: a database that exists but cannot be read is never replaced.
  const inFolder = await readJSONFromDirectoryStatus(handle, PROJECT_DB_FOLDER_FILENAME)
  if (inFolder.status === "missing" && !readOnly) {
    await storage.writeProjectDB(projectId, db, handle).catch(() => undefined)
  }
  // Mark files missing if they disappeared externally (FR-SYS-002).
  // Enhanced .DNGs are synthesised into OPFS, not the picked folder, so a
  // folder-absence check would wrongly flag every one of them missing.
  await Promise.all(
    db.images.map(async (img: ImageRecord) => {
      if (img.enhanced) return
      const file = await getFileFromPath(handle, img.relativePath)
      img.missing = file === null
    })
  )
}

/**
 * The edits no save holds: made in a tab that died before its save (the edit journal). An edit that lost against a newer
 * version of the same photo is kept in a file instead, as a complete copy of the project.
 * @param db - The database as read.
 * @param keep - Keeps a version that lost as a file; false when it could not, and the journal then stays.
 * @returns What to apply once the shared catalog was read, or null when nothing is left.
 */
export async function unsavedEdits(
  db: ProjectDB,
  keep: (copy: ProjectDB) => Promise<boolean>
): Promise<Replay | null> {
  const left = await takeJournal(db.id)
  if (left.length === 0) return null
  const { apply, lost } = planReplay(
    db,
    left.map(e => e.change as EditChange)
  )
  if (lost) {
    const copy = { ...db }
    applyReplay(copy, lost)
    if (!(await keep(copy))) return null // still in the journal
  }
  if (!isEmpty(apply)) return apply
  await settleJournal(db.id, journalMark())
  return null
}

/**
 * The original file of a photo, from its source (folder or OPFS copy).
 * @param projectId - The project it belongs to.
 * @param image - The photo.
 * @param handle - The project folder, when connected.
 * @param folderProject - The project lives in a folder: without the handle there is nothing to read.
 * @returns The original file, or null when unreachable.
 */
export async function readOriginal(
  projectId: string,
  image: ImageRecord,
  handle: FileSystemDirectoryHandle | null,
  folderProject: boolean
): Promise<Blob | null> {
  // Enhanced .DNGs are synthesised into the OPFS `originals` bucket (never the
  // picked folder), so read them from OPFS regardless of project mode —
  // otherwise directory mode would hand back the untouched pre-enhancement RAW.
  if (image.enhanced) return storage.readAsset(projectId, "originals", image.relativePath)
  if (handle) return getFileFromPath(handle, image.relativePath)
  if (folderProject) return null
  return storage.readAsset(projectId, "originals", image.relativePath)
}
