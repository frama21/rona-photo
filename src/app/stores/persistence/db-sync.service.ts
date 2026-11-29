/**
 * Debounced project persistence (TDD §6.3, SRS-ARC-007). The store knows nothing about saving: this module
 * subscribes to it and schedules a save whenever a persisted part of the open project changes. Selection, filters,
 * view state and every other transient field never reach disk.
 */

import { buildProjectDB } from "@/shared/entities/project-db"
import { storage } from "@/core/storage/services/storage.service"
import { AUTOSAVE_DEBOUNCE_MS } from "@/app/config/app.config"
import type { AppStore } from "@/app/stores"
import type { PersistedStore } from "./types/db-sync.types"

let store: PersistedStore | null = null
let pending: ReturnType<typeof setTimeout> | null = null
/** The write in flight (and every write queued behind it). */
let writing: Promise<void> = Promise.resolve()
/** Resolves a directory-mode project's folder handle (registered by the catalog). */
let dirHandleResolver: ((projectId: string) => FileSystemDirectoryHandle | null) | null = null

/** Notes the folder database's modified time after a write (registered by the catalog's db-watch). */
let stampDb: ((projectId: string, handle: FileSystemDirectoryHandle) => Promise<void>) | null = null

/**
 * Lets the catalog register how a database write is noted, without persistence importing it back.
 * @param fn - Records the database file's modified time for a project.
 */
export function registerDbStamp(fn: NonNullable<typeof stampDb>): void {
  stampDb = fn
}

/** While true (the "changed outside RONA" banner is up) nothing is written: the other version must not be lost silently. */
let autosaveHeld = false

/**
 * Stops or resumes saving the open project (the external-change banner holds it until the user chooses).
 * @param held - True to hold every write.
 */
export function holdAutosave(held: boolean): void {
  autosaveHeld = held
}

/** Mirrors rating/label/flag/keywords/collections into the shared catalog after a folder save (ADR-0045). */
let catalogSync:
  | ((
      handle: FileSystemDirectoryHandle,
      images: AppStore["catalog"]["images"],
      collections: AppStore["catalog"]["collections"]
    ) => Promise<unknown>)
  | null = null

/**
 * Lets the catalog register its mirror without persistence importing it back.
 * @param fn - Writes the shared data of the open project into the catalog; it never throws.
 */
export function registerCatalogSync(fn: NonNullable<typeof catalogSync>): void {
  catalogSync = fn
}

/**
 * Lets the catalog supply the folder handle for directory-mode projects without persistence importing it back.
 * @param fn - Maps a project id to its bound folder handle, or null when it is not reachable.
 */
export function registerDirHandleResolver(fn: (projectId: string) => FileSystemDirectoryHandle | null): void {
  dirHandleResolver = fn
}

/**
 * True when a persisted part of the *same* project changed (opening/closing a project is not an edit).
 * @param state - The store state after the change.
 * @param prev - The store state before the change.
 * @returns Whether the change needs saving.
 */
export function persistedProjectChanged(state: AppStore, prev: AppStore): boolean {
  const c = state.catalog
  const p = prev.catalog
  if (!c.projectId || c.projectId !== p.projectId) return false
  return (
    c.images !== p.images ||
    c.collections !== p.collections ||
    c.smartCollections !== p.smartCollections ||
    c.presets !== p.presets ||
    c.exportPresets !== p.exportPresets ||
    c.keywordSets !== p.keywordSets ||
    c.luts !== p.luts ||
    c.thumbSigs !== p.thumbSigs ||
    c.projectSettings !== p.projectSettings ||
    c.projectName !== p.projectName
  )
}

/**
 * Starts saving `api`'s open project. Returns the unsubscribe function.
 * @param api - The app store to watch and save from.
 * @returns A function that stops watching the store.
 */
export function startPersistence(api: PersistedStore): () => void {
  store = api
  return api.subscribe((state, prev) => {
    // Photos just added (an import batch) are saved at once: waiting out the debounce lost them when the tab was
    // reloaded right after the import, since a write started during unload is not guaranteed to finish.
    if (persistedProjectChanged(state, prev))
      scheduleProjectSave(state.catalog.images.length > prev.catalog.images.length)
    // Closing or switching projects with a save pending: write the OLD project from its own snapshot, now.
    else if (prev.catalog.projectId && prev.catalog.projectId !== state.catalog.projectId && pending) {
      clearTimeout(pending)
      pending = null
      void persistNow(prev)
    }
  })
}

/**
 * Writes the project database now: into the bound folder in directory mode, otherwise into OPFS. Read-only and newer-schema projects are never written.
 * @param state - The store state to save; defaults to the current state.
 * @returns Resolves when this write (and every write queued before it) has finished.
 */
function persistNow(state: AppStore | undefined = store?.getState()): Promise<void> {
  // One write at a time, in order: back-to-back import batches must not interleave their atomic writes.
  writing = writing.then(() => writeNow(state)).catch(() => undefined)
  return writing
}

/**
 * Builds and writes the project database (see `persistNow`).
 * @param state - The store state to save.
 */
async function writeNow(state: AppStore | undefined): Promise<void> {
  if (!store || !state) return
  const db = buildProjectDB(state.catalog, new Date().toISOString())
  if (!db || state.catalog.readOnly || autosaveHeld) return // newer-schema projects are never written

  // Directory-mode writes into the project folder. If the folder is unreachable
  // (permission denied / drive removed), the project is read-only — do NOT fall
  // back to OPFS, which would let stale edits diverge from the folder copy.
  const handle = db.settings.mode === "directory" ? (dirHandleResolver?.(db.id) ?? null) : null
  if (db.settings.mode === "directory" && !handle) {
    state.status.setDbSaveStatus("error")
    return
  }

  state.status.setDbSaveStatus("saving")
  try {
    await storage.writeProjectDB(db.id, db, handle)
    if (handle) await stampDb?.(db.id, handle) // our own write is not an outside change
    // An OPFS project keeps its catalog in its OPFS folder.
    const catalogDir = handle ?? (db.settings.mode === "opfs" ? await storage.opfsProjectDir(db.id) : null)
    if (catalogDir) await catalogSync?.(catalogDir, state.catalog.images, state.catalog.collections)
    store.getState().status.setDbSaveStatus("saved")
  } catch (err) {
    console.error("Project DB save failed:", err)
    store.getState().status.setDbSaveStatus("error")
  }
}

/**
 * Schedules a debounced project save (longer for large catalogs) and marks the save status as saving.
 * @param immediate - Save right away instead of debouncing.
 */
export function scheduleProjectSave(immediate = false): void {
  if (!store || store.getState().catalog.readOnly) return
  if (pending) {
    clearTimeout(pending)
    pending = null
  }
  if (immediate) {
    void persistNow()
    return
  }
  store.getState().status.setDbSaveStatus("saving")
  // Large catalogs serialize more data per save — stretch the debounce so
  // rapid slider work doesn't spend main-thread time on JSON (Phase 4 scale)
  const imageCount = store.getState().catalog.images.length
  let delay = AUTOSAVE_DEBOUNCE_MS
  if (imageCount > 5000) delay = AUTOSAVE_DEBOUNCE_MS * 3
  else if (imageCount > 2000) delay = AUTOSAVE_DEBOUNCE_MS * 2
  pending = setTimeout(() => {
    pending = null
    void persistNow()
  }, delay)
}

/** Flush pending writes (called on beforeunload / project close). */
export function flushProjectSave(): void {
  if (pending) {
    clearTimeout(pending)
    pending = null
    void persistNow()
  }
}
