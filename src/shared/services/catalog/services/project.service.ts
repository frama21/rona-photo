/**
 * Project lifecycle: create (directory-bound or OPFS), open, recent list,
 * original-file access, sidecar writing (PRD FR-CAT-001, FR-SYS-002).
 */

import { journalMark, settleJournal, storage, takeJournal } from "@/core/storage/services"
import {
  ensureHandlePermission,
  getFileFromPath,
  loadDirectoryHandle,
  persistDirectoryHandle,
  pickDirectory,
  readJSONFromDirectoryStatus,
  scanDirectory,
  withProjectLock,
  writeFileInDirectory
} from "@/core/storage/helpers"
import { DB_VERSION, PROJECT_DB_FOLDER_FILENAME, SIDECAR_EXTENSION } from "@/app/config"
import { uuid } from "@/shared/helpers"
import { hydrateEditSettings } from "@/shared/entities/edit-settings"
import { hydrateProcessVersion, type ImageRecord } from "@/shared/entities/image-record"
import type { ProjectDB, RecentProject } from "@/shared/entities/project-db"
import { defaultSmartCollections, migrateProjectDB } from "@/shared/entities/project-db"
import { useAppStore } from "@/app/stores"
import {
  applyReplay,
  flushProjectSave,
  isEmpty,
  loadWithoutSaving,
  planReplay,
  scheduleProjectSave,
  whenSaved,
  type EditChange,
  type Replay
} from "@/app/stores/persistence"
import { FOREIGN_BACKUP_SUFFIX, RECENTS_KEY } from "@/shared/services/catalog/constants"
import { reconcileWithFolder } from "@/shared/services/catalog/helpers"
import { keepLosingVersion } from "./keep-version.service"
import { dirHandles } from "./project-registry.service"
import { noteProjectDb } from "./db-watch.service"
import { readCatalogForOpen, syncCatalog } from "./catalog-sync.service"
import { reconcileCatalog } from "./catalog-reconcile.service"
import { setAmbiguities } from "./catalog-ambiguity.service"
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
 * Moves a project to the top of the recent list (at most 10).
 * @param entry - The project's recent entry.
 */
async function updateRecents(entry: RecentProject): Promise<void> {
  const recents = (await storage.kv.get<RecentProject[]>(RECENTS_KEY)) ?? []
  const next = [entry, ...recents.filter(r => r.id !== entry.id)].slice(0, 10)
  await storage.kv.set(RECENTS_KEY, next)
}

/**
 * A new, empty project database.
 * @param id - The project id.
 * @param name - The project name.
 * @param mode - Folder-bound or browser storage.
 * @returns The database.
 */
function emptyDB(id: string, name: string, mode: "directory" | "opfs"): ProjectDB {
  const now = new Date().toISOString()
  return {
    version: DB_VERSION,
    id,
    name,
    createdAt: now,
    updatedAt: now,
    settings: { mode, previewResolution: 1920, writeSidecars: mode === "directory" },
    images: [],
    collections: [],
    smartCollections: defaultSmartCollections(uuid),
    presets: [],
    exportPresets: []
  }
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
    id: db.id,
    name: db.name,
    mode: db.settings.mode,
    settings: db.settings,
    createdAt: db.createdAt,
    // Settings written by an older build can lack fields this build renders
    // with; hydrating on load keeps the engine from ever seeing `undefined`.
    images: db.images.map(img =>
      hydrateProcessVersion({
        ...img,
        editSettings: hydrateEditSettings(img.editSettings),
        // Undo and snapshots restore these verbatim, so they need the same fill-in as the live settings.
        history: (img.history ?? []).map(h => ({ ...h, settings: hydrateEditSettings(h.settings) })),
        snapshots: (img.snapshots ?? []).map(s => ({ ...s, settings: hydrateEditSettings(s.settings) }))
      })
    ),
    collections: db.collections,
    smartCollections: db.smartCollections,
    presets: db.presets,
    exportPresets: db.exportPresets,
    // v1.3.0 forgot this line: keyword sets vanished on every open and the next save wrote the empty list.
    keywordSets: db.keywordSets,
    luts: db.luts,
    thumbSigs: db.thumbSigs ?? {},
    readOnly: opts.readOnly,
    photosMissing: opts.photosMissing,
    catalogStatus: opts.catalogStatus
  }
  noteProjectDb(db.id, opts.version)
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
  const db = emptyDB(projectId, handle.name, "directory")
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
  await updateRecents({
    id: projectId,
    name: db.name,
    mode: "directory",
    imageCount: 0,
    lastOpenedAt: new Date().toISOString()
  })
  return projectId
}

/**
 * Keeps a one-time copy of a database that another device wrote, the first time this device opens it for writing
 * (ADR-0027). An existing copy is never overwritten: the first one is the untouched original.
 * @param handle - The project folder.
 * @param raw - The database exactly as read.
 */
async function backupForeignDB(handle: FileSystemDirectoryHandle, raw: unknown): Promise<void> {
  const name = `${PROJECT_DB_FOLDER_FILENAME}${FOREIGN_BACKUP_SUFFIX}`
  if (await getFileFromPath(handle, name)) return
  await writeFileInDirectory(handle, name, JSON.stringify(raw)).catch(() => false)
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
  // A folder dropped on Welcome is the same as a picked one, once it can be written to.
  const handle = dropped ?? (await pickDirectory("readwrite"))
  if (!handle || (dropped && !(await ensureHandlePermission(handle, "readwrite")))) return null

  const turn = ++opening
  flushProjectSave()
  await whenSaved() // it may be the open project: its last edits are in the file then
  const known = await readJSONFromDirectoryStatus<ProjectDB>(handle, PROJECT_DB_FOLDER_FILENAME)
  // Read again with the project's lock, now that its id is known: another tab may be writing it.
  const [version, found] =
    known.status === "ok"
      ? await withProjectLock(known.data.id, async () => [
          await storage.projectDBVersion(known.data.id, handle),
          await readJSONFromDirectoryStatus<ProjectDB>(handle, PROJECT_DB_FOLDER_FILENAME)
        ])
      : [null, known]
  if (turn !== opening) return null
  if (found.status === "corrupt") return { kind: "corrupt" }
  if (found.status === "missing") {
    return { kind: "new", projectId: await createEmptyFolderProject(handle), handle }
  }

  // Schema evolution (SRS-DAT-002…004): a newer database opens read-only and untouched; an older one is backed up
  // before anything can write the migrated form back.
  const migration = migrateProjectDB(found.data)
  const readOnly = migration.status === "newer"
  const db = migration.db
  db.settings = { ...db.settings, mode: "directory" }
  const projectId = db.id

  if (!readOnly) {
    if (migration.status === "ok" && migration.applied.length > 0) {
      await storage.backupProjectDB(projectId, found.data, handle)
    }
    // This device has never opened this project: keep the other device's file as it was.
    if (!(await loadDirectoryHandle(projectId))) await backupForeignDB(handle, found.data)
  }

  const scanned = await scanDirectory(handle, true)
  const replay = readOnly ? null : await unsavedEdits(db)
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
  await updateRecents({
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
  const db = emptyDB(projectId, name, "opfs")
  await storage.writeProjectDB(projectId, db)
  // The catalog of an OPFS project lives in its OPFS folder (only RONA sees it): sync state starts for this folder.
  const root = await storage.opfsProjectDir(projectId)
  const catalog = root ? await readCatalogForOpen(root, db) : null
  catalog?.commit()
  loadIntoStore(db, { version: await storage.projectDBVersion(projectId), catalogStatus: catalog?.status })
  await updateRecents({
    id: projectId,
    name,
    mode: "opfs",
    imageCount: 0,
    lastOpenedAt: new Date().toISOString()
  })
  return projectId
}

/**
 * Re-attaches a directory project's folder: seeds a missing in-folder DB and flags photos gone from disk; with no
 * folder every photo is flagged missing (read-only from previews).
 * @param projectId - The project id.
 * @param db - The loaded database (images mutated).
 * @param handle - The reconnected folder, or null when unreachable.
 * @param readOnly - Whether the project opens read-only.
 */
async function reconnectFolder(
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
  dirHandles.set(projectId, handle)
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
    db.images.map(async img => {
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
 * @returns What to apply once the shared catalog was read, or null when nothing is left.
 */
async function unsavedEdits(db: ProjectDB): Promise<Replay | null> {
  const left = await takeJournal(db.id)
  if (left.length === 0) return null
  const { apply, lost } = planReplay(
    db,
    left.map(e => e.change as EditChange)
  )
  if (lost) {
    const copy = { ...db }
    applyReplay(copy, lost)
    if (!(await keepLosingVersion(copy, dirHandles.get(db.id) ?? null))) return null // still in the journal
  }
  if (!isEmpty(apply)) return apply
  await settleJournal(db.id, journalMark())
  return null
}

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
  // Reconnect the folder handle first (directory-mode; null for OPFS or when
  // permission is denied), so the DB is read from the folder when present.
  let handle = await loadDirectoryHandle(projectId)
  if (handle && !(await ensureHandlePermission(handle, "readwrite"))) {
    handle = null // folder unreachable → read-only
  }

  // A project closed a moment ago may still be saving: read what that save leaves.
  if (!opts.inPlace) flushProjectSave()
  await whenSaved()
  const [seen, read] = await withProjectLock(projectId, async () => [
    await storage.projectDBVersion(projectId, handle),
    await storage.readProjectDB<ProjectDB>(projectId, handle)
  ])
  if (!wanted()) return !opts.inPlace
  if (!read) return false
  const { imagesMissing: photosMissing = 0, ...raw } = read

  // Schema evolution (SRS-DAT-002…004): a newer database opens read-only and untouched; an older one is backed up
  // before anything can write the migrated form back.
  const migration = migrateProjectDB(raw)
  // With photos no copy of which could be read, saving would make the loss permanent.
  const readOnly = migration.status === "newer" || photosMissing > 0
  const db = migration.db
  if (!readOnly && migration.status === "ok" && migration.applied.length > 0) {
    await storage.backupProjectDB(projectId, raw, handle)
  }

  const replay = readOnly || opts.inPlace ? null : await unsavedEdits(db)
  if (db.settings.mode === "directory") await reconnectFolder(projectId, db, handle, readOnly)
  const version = seen ?? (await storage.projectDBVersion(projectId, handle)) // just seeded in the folder
  const folder = db.settings.mode === "directory" ? handle : null
  // The folder is scanned once: files another app moved (NATA's sort folders) are re-linked like a restored project,
  // files added since are imported below.
  const scanned = folder && !readOnly ? await scanDirectory(folder, true) : []
  const toImport = folder && !readOnly ? reconcileWithFolder(db.images, scanned).toImport : []
  const ambiguous = folder && !readOnly ? await reconcileCatalog(folder, async () => scanned) : []
  // An OPFS project keeps its catalog in its OPFS folder: same read, sync and mirror rules, no folder scan.
  const catalogDir = folder ?? (db.settings.mode === "opfs" ? await storage.opfsProjectDir(projectId) : null)
  const catalog = catalogDir ? await readCatalogForOpen(catalogDir, db) : null

  if (!wanted()) return !opts.inPlace
  if (replay) applyReplay(db, replay)
  catalog?.commit()
  if (opts.inPlace) void settleJournal(projectId, journalMark()) // saved, or kept in a file by the caller
  loadIntoStore(db, { version, readOnly, photosMissing, catalogStatus: catalog?.status, inPlace: opts.inPlace })
  if (replay) scheduleProjectSave(true)
  if (catalogDir && !readOnly) await syncCatalog(catalogDir, db.images, db.collections, projectId)
  if (folder) setAmbiguities(folder, ambiguous)
  if (toImport.length > 0)
    newFiles.set(projectId, toImport) // imported by `openProjectWithNewFiles`
  else newFiles.delete(projectId)
  await updateRecents({
    id: db.id,
    name: db.name,
    mode: db.settings.mode,
    imageCount: db.images.length,
    lastOpenedAt: new Date().toISOString()
  })
  return true
}

/**
 * Deletes a project's browser storage and removes it from the recent list (a bound folder is left untouched).
 * @param projectId - The project id.
 */
export async function deleteProjectById(projectId: string): Promise<void> {
  await storage.deleteProject(projectId)
  const recents = (await storage.kv.get<RecentProject[]>(RECENTS_KEY)) ?? []
  await storage.kv.set(
    RECENTS_KEY,
    recents.filter(r => r.id !== projectId)
  )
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

  // Enhanced .DNGs are synthesised into the OPFS `originals` bucket (never the
  // picked folder), so read them from OPFS regardless of project mode —
  // otherwise directory mode would hand back the untouched pre-enhancement RAW.
  if (image.enhanced) return storage.readAsset(projectId, "originals", image.relativePath)

  const handle = dirHandles.get(projectId)
  if (handle) return getFileFromPath(handle, image.relativePath)
  const { catalog } = useAppStore.getState()
  if (catalog.projectId === projectId && catalog.projectMode === "directory") return null
  return storage.readAsset(projectId, "originals", image.relativePath)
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

  const sidecar = {
    app: "RONA",
    version: DB_VERSION,
    fileName: image.fileName,
    updatedAt: new Date().toISOString(),
    rating: image.rating,
    colorLabel: image.colorLabel,
    flag: image.flag,
    keywords: image.keywords,
    metadata: image.metadata,
    editSettings: image.editSettings,
    masks: image.masks
  }
  const sidecarPath = image.relativePath.replace(/\.[^.]+$/, "") + SIDECAR_EXTENSION
  const written = await writeFileInDirectory(handle, sidecarPath, JSON.stringify(sidecar, null, 2))

  if (written) {
    // Also write a camera-raw (crs:) .xmp sidecar; its failure never
    // affects the .rona.json result. Lazy import keeps the XMP serializer
    // out of the catalog chunk.
    try {
      const { editSettingsToXmpString } = await import("@/shared/entities/xmp")
      const xmpPath = image.relativePath.replace(/\.[^.]+$/, "") + ".xmp"
      await writeFileInDirectory(handle, xmpPath, editSettingsToXmpString(image))
    } catch {
      // ignore — XMP sidecar is best-effort
    }
  }
  return written
}

/** Keeps recent-project image counts fresh after imports. */
export async function refreshRecentCount(): Promise<void> {
  const c = useAppStore.getState().catalog
  if (!c.projectId) return
  await updateRecents({
    id: c.projectId,
    name: c.projectName,
    mode: c.projectMode,
    imageCount: c.images.length,
    lastOpenedAt: new Date().toISOString()
  })
}
