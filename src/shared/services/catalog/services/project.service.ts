/**
 * Project lifecycle: create (directory-bound or OPFS), open, recent list,
 * original-file access, sidecar writing (PRD FR-CAT-001, FR-SYS-002).
 */

import { journalMark, settleJournal, storage } from "@/core/storage/services"
import {
  ensureHandlePermission,
  loadDirectoryHandle,
  persistDirectoryHandle,
  scanDirectory
} from "@/core/storage/helpers"
import {
  emptyProjectDB,
  openPlan,
  toLoadedProject,
  addRecent,
  keepForeignCopy,
  markMissingPhotos,
  readFolderProject,
  readOriginal,
  readProjectLocked,
  removeRecent,
  unsavedEdits,
  writeSidecarFiles,
  type Replay
} from "@/core/project"
import { SIDECAR_EXTENSION } from "@/app/config"
import { uuid, pickDirectory } from "@/shared/helpers"
import type { ImageRecord } from "@/core/entities/image-record"
import type { ProjectDB } from "@/core/entities/project-db"
import { useAppStore } from "@/app/stores"
import {
  applyReplay,
  flushProjectSave,
  loadWithoutSaving,
  scheduleProjectSave,
  whenSaved
} from "@/app/stores/persistence"
import { reconcileWithFolder } from "@/shared/services/catalog/helpers"
import { keepLosingVersion } from "./keep-version.service"
import { dirHandles } from "./project-registry.service"
import { noteProjectDb } from "./db-watch.service"
import { readCatalogForOpen, syncCatalog } from "./catalog-sync.service"
import { reconcileCatalog } from "./catalog-reconcile.service"
import { setAmbiguities } from "./catalog-ambiguity.service"
import { wirePersistence } from "./persistence-wiring.service"
import type { OpenFolderOutcome } from "@/shared/services/catalog/types"
import type { ScannedFile } from "@/core/storage/types"

/**
 * Callbacks run whenever a project is (re)loaded, before its state lands in the store. Rendering registers
 * its renderer disposal here so the catalog never imports rendering (dependency inversion, ADR-0001).
 */
const projectSwitchHooks: Array<() => void> = []

/** Counts requests to open a project: only the latest one may reach the store, whichever loads last. */
let opening = 0

/** Files a recent project's folder gained since it was last open, waiting to be imported, by project id. */
const newFiles = new Map<string, ScannedFile[]>()

/**
 * Hands out (once) the files `openProject` found new in the project's folder.
 * @param projectId - The project id.
 * @returns The files, or none.
 */
export function takeNewFiles(projectId: string): ScannedFile[] {
  const files = newFiles.get(projectId) ?? []
  newFiles.delete(projectId)
  return files
}

/**
 * Registers a callback run whenever a project opens or switches (to release per-project caches).
 * @param hook - The callback.
 */
export function onProjectSwitch(hook: () => void): void {
  projectSwitchHooks.push(hook)
}

/**
 * Loads a project database into the store, after releasing the previous project's resources.
 * @param db - The project database.
 * @param opts - How it opens, and `version`: the stamp of the database it came from (taken before reading it, so a
 * change made by someone else since is noticed).
 */
function loadIntoStore(
  db: ProjectDB,
  opts: {
    version: string | null
    readOnly?: boolean
    photosMissing?: number
    catalogStatus?: "none" | "valid" | "readonly" | "corrupt"
    inPlace?: boolean
  }
): void {
  // Opening a project (possibly switching from another) must not leak the
  // previous one's object URLs or reuse its offscreen thumbnail renderer.
  storage.releaseUrls()
  for (const hook of projectSwitchHooks) hook()
  const project = {
    ...toLoadedProject(db),
    readOnly: opts.readOnly,
    photosMissing: opts.photosMissing,
    catalogStatus: opts.catalogStatus
  }
  noteProjectDb(db.id, opts.version)
  wirePersistence()
  loadWithoutSaving(() => useAppStore.getState().catalog.setProject(project))
  // A reload in place keeps the screen the user is on.
  if (!opts.inPlace) useAppStore.getState().ui.setView("library")
}

/**
 * Creates a new, empty project bound to `handle` and writes its database into the folder. Only ever called when the
 * folder has no database at all: it would otherwise overwrite one.
 * @param handle - The picked folder.
 * @returns The new project's id.
 */
async function createEmptyFolderProject(handle: FileSystemDirectoryHandle): Promise<string> {
  opening += 1
  const projectId = uuid()
  const db = emptyProjectDB(projectId, handle.name, "directory", uuid)
  // Register the handle first so the DB is created as `.rona-db.json` in the
  // picked folder (FR-CAT-001), not in OPFS.
  dirHandles.set(projectId, handle)
  await persistDirectoryHandle(projectId, handle)
  await storage.writeProjectDB(projectId, db, handle)
  // A folder that came with a shared catalog (written by NATA, say): moved files are found again by their
  // fingerprint, and the photos imported next take their marks from it (ADR-0045).
  const ambiguous = await reconcileCatalog(handle, () => scanDirectory(handle, true))
  const catalog = await readCatalogForOpen(handle, db)
  catalog.commit()
  loadIntoStore(db, { version: await storage.projectDBVersion(projectId, handle), catalogStatus: catalog.status })
  setAmbiguities(handle, ambiguous)
  await addRecent({
    id: projectId,
    name: db.name,
    mode: "directory",
    imageCount: 0,
    lastOpenedAt: new Date().toISOString()
  })
  return projectId
}

/**
 * The folder "Open folder" works on: a dropped one once it can be written to (the same as a picked one), else the picked one.
 * @param dropped - A folder handle from a drop.
 * @returns The folder, or null when the picker was cancelled or write access to a dropped folder was refused.
 */
async function folderToOpen(dropped?: FileSystemDirectoryHandle): Promise<FileSystemDirectoryHandle | null> {
  const handle = dropped ?? (await pickDirectory("readwrite"))
  if (!handle) return null
  if (dropped && !(await ensureHandlePermission(handle, "readwrite"))) return null
  return handle
}

/**
 * Keeps what the database file held before this open changes anything: a backup of an older schema, and the other
 * device's file when this device has never opened the project.
 * @param projectId - The project id.
 * @param data - The database as read from the folder.
 * @param handle - The project folder.
 * @param upgraded - True when the schema had to be migrated.
 */
async function backUpBeforeOpen(
  projectId: string,
  data: Parameters<typeof keepForeignCopy>[1],
  handle: FileSystemDirectoryHandle,
  upgraded: boolean
): Promise<void> {
  if (upgraded) await storage.backupProjectDB(projectId, data, handle)
  // This device has never opened this project: keep the other device's file as it was.
  if (!(await loadDirectoryHandle(projectId))) await keepForeignCopy(handle, data)
}

/**
 * "Open folder": binds a project to a user-picked folder. A `.rona-db.json` already in the folder is the source of
 * truth — it is loaded (never rebuilt) and only reconciled with the files on disk (FL-01, ADR-0027). A folder with
 * no database becomes a new project. A database that cannot be read is left untouched and nothing is opened.
 * @param dropped - A folder handle from a drop; without it the folder picker opens.
 * @returns What happened, or null when the picker was cancelled, write access to a dropped folder was refused, or
 * another project was asked for meanwhile.
 */
export async function openProjectFromDirectory(dropped?: FileSystemDirectoryHandle): Promise<OpenFolderOutcome> {
  const handle = await folderToOpen(dropped)
  if (!handle) return null

  const turn = ++opening
  flushProjectSave()
  await whenSaved() // it may be the open project: its last edits are in the file then
  const [version, found] = await readFolderProject(handle)
  if (turn !== opening) return null
  if (found.status === "corrupt") return { kind: "corrupt" }
  if (found.status === "missing") {
    return { kind: "new", projectId: await createEmptyFolderProject(handle), handle }
  }

  // Schema evolution and backups: see `openPlan`.
  const { db, readOnly, upgraded } = openPlan(found.data, 0)
  db.settings = { ...db.settings, mode: "directory" }
  const projectId = db.id

  if (!readOnly) await backUpBeforeOpen(projectId, found.data, handle, upgraded)

  const scanned = await scanDirectory(handle, true)
  const replay = readOnly ? null : await keptEdits(db, handle)
  const reconcile = reconcileWithFolder(db.images, scanned)
  // Catalog first (ADR-0045): the shared catalog's data wins; a photo it does not know is migrated from the database.
  const ambiguous = readOnly ? [] : await reconcileCatalog(handle, async () => scanned)
  const catalog = await readCatalogForOpen(handle, db)

  await persistDirectoryHandle(projectId, handle)
  if (turn !== opening) return null
  dirHandles.set(projectId, handle)
  if (replay) applyReplay(db, replay)
  catalog.commit()
  loadIntoStore(db, { version, readOnly, catalogStatus: catalog.status })
  if (replay) scheduleProjectSave(true)
  if (!readOnly) await syncCatalog(handle, db.images, db.collections, projectId)
  setAmbiguities(handle, ambiguous)
  await addRecent({
    id: projectId,
    name: db.name,
    mode: "directory",
    imageCount: db.images.length,
    lastOpenedAt: new Date().toISOString()
  })
  return { kind: "restored", projectId, handle, readOnly, reconcile }
}

/**
 * Creates an OPFS-backed project (fallback path, all browsers).
 * @param name - The project name.
 * @returns The new project's id.
 */
export async function createOpfsProject(name: string): Promise<string> {
  opening += 1
  const projectId = uuid()
  const db = emptyProjectDB(projectId, name, "opfs", uuid)
  await storage.writeProjectDB(projectId, db)
  // The catalog of an OPFS project lives in its OPFS folder (only RONA sees it): sync state starts for this folder.
  const root = await storage.opfsProjectDir(projectId)
  const catalog = root ? await readCatalogForOpen(root, db) : null
  catalog?.commit()
  loadIntoStore(db, { version: await storage.projectDBVersion(projectId), catalogStatus: catalog?.status })
  await addRecent({
    id: projectId,
    name,
    mode: "opfs",
    imageCount: 0,
    lastOpenedAt: new Date().toISOString()
  })
  return projectId
}

/**
 * The journaled edits of a project that no save holds; a version that lost goes into a file beside it.
 * @param db - The database as read.
 * @param folder - The project folder, or null for browser storage; `dirHandles` does not have it yet at this point.
 * @returns What to apply, or null.
 */
const keptEdits = (db: ProjectDB, folder: FileSystemDirectoryHandle | null): Promise<Replay | null> =>
  unsavedEdits(db, copy => keepLosingVersion(copy, folder))

/**
 * Opens a recent project, reconnecting its folder when it has one; a project written by a newer build opens read-only.
 * @param projectId - The project id.
 * @param opts - `inPlace`: reload the project the user has open without leaving the current screen; `wanted`: asked
 * right before the store changes, false leaves everything as it is.
 * @returns True when the project opened, or when another one was asked for meanwhile (that one opens instead).
 */
export async function openProject(
  projectId: string,
  opts: { inPlace?: boolean; wanted?: () => boolean } = {}
): Promise<boolean> {
  const turn = opts.inPlace ? opening : ++opening
  /**
   * Whether this is still the project to show.
   * @returns False when another one was asked for, or the caller changed its mind.
   */
  const wanted = () => turn === opening && (opts.wanted?.() ?? true)
  // Reconnect the folder handle first, so the DB is read from the folder when present.
  const handle = await reconnectFolder(projectId)

  // A project closed a moment ago may still be saving: read what that save leaves.
  if (!opts.inPlace) flushProjectSave()
  await whenSaved()
  const [seen, read] = await readProjectLocked(projectId, handle)
  if (!wanted()) return !opts.inPlace
  if (!read) return false
  const { imagesMissing: photosMissing = 0, ...raw } = read

  // Schema evolution and backups: see `openPlan`.
  const { db, readOnly, upgraded } = openPlan(raw, photosMissing)
  if (!readOnly && upgraded) await storage.backupProjectDB(projectId, raw, handle)

  const folder = db.settings.mode === "directory" ? handle : null
  const replay = readOnly || opts.inPlace ? null : await keptEdits(db, folder)
  await bindFolder(projectId, db, handle, readOnly)
  const version = seen ?? (await storage.projectDBVersion(projectId, handle)) // just seeded in the folder
  const { toImport, ambiguous } = await scanForOpen(db, folder, readOnly)
  // An OPFS project keeps its catalog in its OPFS folder: same read, sync and mirror rules, no folder scan.
  const catalogDir = folder ?? (db.settings.mode === "opfs" ? await storage.opfsProjectDir(projectId) : null)
  const catalog = catalogDir ? await readCatalogForOpen(catalogDir, db) : null

  if (!wanted()) return !opts.inPlace
  if (replay) applyReplay(db, replay)
  catalog?.commit()
  if (opts.inPlace) void settleJournal(projectId, journalMark()) // saved, or kept in a file by the caller
  loadIntoStore(db, { version, readOnly, photosMissing, catalogStatus: catalog?.status, inPlace: opts.inPlace })
  if (replay) scheduleProjectSave(true)
  await settleOpen(projectId, db, { catalogDir, folder, readOnly, ambiguous, toImport })
  return true
}

/**
 * Reconnects the folder handle of a recent project.
 * @param projectId - The project id.
 * @returns The handle (directory mode), or null for OPFS, when none was kept or when write permission is denied
 * (the folder is unreachable, so the project opens read-only).
 */
async function reconnectFolder(projectId: string): Promise<FileSystemDirectoryHandle | null> {
  const handle = await loadDirectoryHandle(projectId)
  if (handle && !(await ensureHandlePermission(handle, "readwrite"))) return null
  return handle
}

/**
 * Registers the folder of a directory-mode project and marks the photos that are gone from it.
 * @param projectId - The project id.
 * @param db - The project database.
 * @param handle - The reconnected folder, if any.
 * @param readOnly - True when the project opens read-only.
 */
async function bindFolder(
  projectId: string,
  db: ProjectDB,
  handle: FileSystemDirectoryHandle | null,
  readOnly: boolean
): Promise<void> {
  if (db.settings.mode !== "directory") return
  if (handle) dirHandles.set(projectId, handle)
  await markMissingPhotos(projectId, db, handle, readOnly)
}

/**
 * Scans the project folder once: files another app moved (NATA's sort folders) are re-linked like a restored project,
 * files added since are imported afterwards.
 * @param db - The project database.
 * @param folder - The project folder, or null (OPFS project, or folder unreachable).
 * @param readOnly - True when the project opens read-only (nothing is scanned then).
 * @returns The files to import and the catalog entries that several files could answer to.
 */
async function scanForOpen(db: ProjectDB, folder: FileSystemDirectoryHandle | null, readOnly: boolean) {
  if (!folder || readOnly) return { toImport: [], ambiguous: [] }
  const scanned = await scanDirectory(folder, true)
  const { toImport } = reconcileWithFolder(db.images, scanned)
  return { toImport, ambiguous: await reconcileCatalog(folder, async () => scanned) }
}

/**
 * The last steps of opening a project, after its state is in the store: sync the catalog, queue the questions about
 * ambiguous files, keep the new files for `openProjectWithNewFiles`, and put the project on the recent list.
 * @param projectId - The project id.
 * @param db - The project database.
 * @param ctx - Where the catalog lives (`catalogDir`), the project folder, and what the scan found.
 * @param ctx.catalogDir - The folder holding the catalog, or null.
 * @param ctx.folder - The project folder, or null.
 * @param ctx.readOnly - True when the project opened read-only.
 * @param ctx.ambiguous - Catalog entries that several files could answer to.
 * @param ctx.toImport - Files the folder gained since the project was last open.
 */
async function settleOpen(
  projectId: string,
  db: ProjectDB,
  ctx: {
    catalogDir: FileSystemDirectoryHandle | null
    folder: FileSystemDirectoryHandle | null
    readOnly: boolean
    ambiguous: Awaited<ReturnType<typeof reconcileCatalog>>
    toImport: ScannedFile[]
  }
): Promise<void> {
  const { catalogDir, folder, readOnly, ambiguous, toImport } = ctx
  if (catalogDir && !readOnly) await syncCatalog(catalogDir, db.images, db.collections, projectId)
  if (folder) setAmbiguities(folder, ambiguous)
  if (toImport.length > 0) newFiles.set(projectId, toImport)
  else newFiles.delete(projectId)
  await addRecent({
    id: db.id,
    name: db.name,
    mode: db.settings.mode,
    imageCount: db.images.length,
    lastOpenedAt: new Date().toISOString()
  })
}

/**
 * Deletes a project's browser storage and removes it from the recent list (a bound folder is left untouched).
 * @param projectId - The project id.
 */
export async function deleteProjectById(projectId: string): Promise<void> {
  await storage.deleteProject(projectId)
  await removeRecent(projectId)
  dirHandles.delete(projectId)
}

/**
 * Fetches the original file for an image from its source (folder or OPFS copy).
 * @param image - The photo.
 * @param projectId - The project it belongs to (the open one by default).
 * @returns The original file, or null when unreachable.
 */
export async function getOriginalBlob(
  image: ImageRecord,
  projectId = useAppStore.getState().catalog.projectId
): Promise<Blob | null> {
  if (!projectId) return null
  const { catalog } = useAppStore.getState()
  const folderProject = catalog.projectId === projectId && catalog.projectMode === "directory"
  return readOriginal(projectId, image, dirHandles.get(projectId) ?? null, folderProject)
}

/**
 * Writes a .rona.json sidecar next to the original (directory mode only).
 * @param image - The photo.
 * @returns True when the sidecar was written.
 */
export async function writeSidecar(image: ImageRecord): Promise<boolean> {
  const state = useAppStore.getState().catalog
  if (!state.projectId || state.projectMode !== "directory" || !state.projectSettings.writeSidecars) {
    return false
  }
  const handle = dirHandles.get(state.projectId)
  if (!handle) return false

  return writeSidecarFiles(handle, image, SIDECAR_EXTENSION)
}

/** Keeps recent-project image counts fresh after imports. */
export async function refreshRecentCount(): Promise<void> {
  const c = useAppStore.getState().catalog
  if (!c.projectId) return
  await addRecent({
    id: c.projectId,
    name: c.projectName,
    mode: c.projectMode,
    imageCount: c.images.length,
    lastOpenedAt: new Date().toISOString()
  })
}
