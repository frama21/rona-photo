/**
 * Debounced project persistence (TDD §6.3, SRS-ARC-007). The store knows nothing about saving: this module
 * subscribes to it and schedules a save whenever a persisted part of the open project changes. Selection, filters,
 * view state and every other transient field never reach disk.
 */

import { buildProjectDB } from "@/shared/entities/project-db"
import { withProjectLock } from "@/core/storage/helpers"
import { journalEdit, journalMark, settleJournal, storage } from "@/core/storage/services"
import { AUTOSAVE_DEBOUNCE_MS } from "@/app/config"
import type { AppStore } from "@/app/stores"
import { diffEdits } from "../helpers"
import type { DbWatch, PersistedStore } from "../types"

let store: PersistedStore | null = null
let pending: ReturnType<typeof setTimeout> | null = null
/** The write in flight (and every write queued behind it). */
let writing: Promise<void> = Promise.resolve()
/** Writes queued or in flight. */
let queued = 0
/** The open project's last write failed. */
let failed = false
/** Resolves a directory-mode project's folder handle (registered by the catalog). */
let dirHandleResolver: ((projectId: string) => FileSystemDirectoryHandle | null) | null = null

/** Tells this tab's writes from everyone else's (registered by the catalog). */
let watch: DbWatch | null = null

/**
 * Lets the catalog supply the database watch, without persistence importing it back.
 * @param w - The watch.
 */
export function registerDbWatch(w: DbWatch): void {
  watch = w
}

/**
 * The project whose "changed outside RONA" banner is up: nothing of it is written, the other version must not be lost
 * silently.
 */
let heldProject: string | null = null

/**
 * Stops or resumes saving the open project (the external-change banner holds it until the user chooses).
 * @param held - True to hold every write.
 */
export function holdAutosave(held: boolean): void {
  heldProject = held ? (store?.getState().catalog.projectId ?? null) : null
}

/**
 * Whether the open project has changes that are not on disk yet: waiting, being written, refused or failed.
 * @returns True when loading another version would drop something.
 */
export const hasUnsavedChanges = (): boolean => pending !== null || queued > 0 || failed || heldProject !== null

/**
 * Waits for the writes this tab has started.
 * @returns Resolves when the last of them ended.
 */
export const whenSaved = (): Promise<void> => writing

/** The state the edit journal covers so far. */
let noted: AppStore["catalog"] | null = null

/**
 * Notes the edits finished since the last call in the journal.
 * @param c - The catalog state now.
 * @param drags - Also note a slider that is still being dragged.
 */
function noteEdits(c: AppStore["catalog"], drags = false): void {
  if (noted && noted.projectId === c.projectId && c.projectId && !c.readOnly) {
    const { change, dragged } = diffEdits(noted, c, drags)
    if (change) journalEdit(c.projectId, change)
    if (dragged.size > 0) {
      noted = { ...c, images: c.images.map(i => dragged.get(i.id) ?? i) }
      return
    }
  }
  noted = c
}

/** True while a project is put into the store: what it brings is not an edit. */
let loading = false

/**
 * Puts a project into the store without taking its contents for an edit. A save still waiting for the version it
 * replaces is dropped.
 * @param load - Sets the store.
 */
export function loadWithoutSaving(load: () => void): void {
  loading = true
  try {
    load()
  } finally {
    loading = false
  }
}

/** Mirrors rating/label/flag/keywords/collections into the shared catalog after a folder save (ADR-0045). */
let catalogSync:
  | ((
      handle: FileSystemDirectoryHandle,
      images: AppStore["catalog"]["images"],
      collections: AppStore["catalog"]["collections"],
      projectId: string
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
  noted = api.getState().catalog
  return api.subscribe((state, prev) => {
    if (prev.catalog.projectId !== state.catalog.projectId) {
      leaveProject(prev)
      noted = state.catalog
    } else if (loading) {
      if (state.catalog === prev.catalog) return
      cancelPending()
      failed = false
      noted = state.catalog
    } else if (persistedProjectChanged(state, prev)) {
      noteEdits(state.catalog)
      // Photos just added (an import batch) are saved at once: waiting out the debounce lost them when the tab was
      // reloaded right after the import, since a write started during unload is not guaranteed to finish.
      scheduleProjectSave(state.catalog.images.length > prev.catalog.images.length)
    }
  })
}

/** Drops the save that waits for its debounce. */
function cancelPending(): void {
  if (pending) clearTimeout(pending)
  pending = null
}

/**
 * Closing or switching projects: what is not saved yet is written from the OLD project's own snapshot, now. A version
 * that was waiting for the user's choice goes into a copy instead: the other one is on disk.
 * @param prev - The state the project was left in.
 */
function leaveProject(prev: AppStore): void {
  const id = prev.catalog.projectId
  if (!id) return
  failed = false
  if (heldProject === id) {
    cancelPending()
    heldProject = null
    prev.status.setExternalDbChange(false)
    noteEdits(prev.catalog, true)
    const db = buildProjectDB(prev.catalog, new Date().toISOString())
    const mark = journalMark()
    if (db && watch)
      void watch.keepCopy(db, folderOf(id, db.settings.mode)).then(kept => void (kept && settleJournal(id, mark)))
  } else if (pending) {
    cancelPending()
    void persistNow(prev)
  }
}

/**
 * The folder a project's database lives in.
 * @param id - The project.
 * @param mode - Its mode.
 * @returns The folder, or null for browser storage (or when it is unreachable).
 */
const folderOf = (id: string, mode: string): FileSystemDirectoryHandle | null =>
  mode === "directory" ? (dirHandleResolver?.(id) ?? null) : null

/**
 * Writes the project database now: into the bound folder in directory mode, otherwise into OPFS. Read-only and newer-schema projects are never written.
 * @param state - The store state to save; defaults to the current state.
 * @returns Resolves when this write (and every write queued before it) has finished.
 */
function persistNow(state: AppStore | undefined = store?.getState()): Promise<void> {
  if (!state) return writing
  noteEdits(state.catalog, true) // so the journal knows every state that reaches the disk
  const mark = journalMark()
  queued += 1
  // One write at a time, in order: back-to-back import batches must not interleave their atomic writes.
  writing = writing
    .then(() => writeNow(state, mark))
    .catch(() => false)
    .then(saved => {
      queued -= 1
      // "Saved" only when nothing newer waits: an edit made during the write is not on disk yet.
      if (saved && !hasUnsavedChanges()) store?.getState().status.setDbSaveStatus("saved")
    })
  return writing
}

/**
 * Builds and writes the project database (see `persistNow`).
 * @param state - The store state to save.
 * @param mark - The journal mark of that state.
 * @returns True when the database is on disk.
 */
async function writeNow(state: AppStore, mark: number): Promise<boolean> {
  if (!store) return false
  const db = buildProjectDB(state.catalog, new Date().toISOString())
  if (!db || state.catalog.readOnly || heldProject === db.id) return false // newer-schema projects are never written
  /**
   * Whether the project being written is still the open one.
   * @returns True when it is.
   */
  const isOpen = () => store?.getState().catalog.projectId === db.id

  // Directory-mode writes into the project folder. If the folder is unreachable
  // (permission denied / drive removed), the project is read-only — do NOT fall
  // back to OPFS, which would let stale edits diverge from the folder copy.
  const handle = folderOf(db.id, db.settings.mode)
  if (db.settings.mode === "directory" && !handle) {
    failed = isOpen()
    state.status.setDbSaveStatus("error")
    return false
  }

  state.status.setDbSaveStatus("saving")
  try {
    const written = await withProjectLock(db.id, async () => {
      // Another tab, app or tool wrote it since: saving now would drop that version.
      if (await watch?.changed(db.id, handle)) return null
      const result = await storage.writeProjectDB(db.id, db, handle)
      await watch?.stamp(db.id, handle) // our own write is not an outside change
      return result
    })
    if (!written) {
      if (isOpen()) {
        heldProject = db.id
        store.getState().status.setExternalDbChange(true)
      } else if (await watch?.keepCopy(db, handle)) await settleJournal(db.id, mark)
      return false
    }
    if (isOpen()) failed = false
    void settleJournal(db.id, mark)
    if (written.backedUp === false) watch?.backupFailed()
    // An OPFS project keeps its catalog in its OPFS folder.
    const catalogDir = handle ?? (db.settings.mode === "opfs" ? await storage.opfsProjectDir(db.id) : null)
    if (catalogDir) await catalogSync?.(catalogDir, state.catalog.images, state.catalog.collections, db.id)
    return true
  } catch (err) {
    console.error("Project DB save failed:", err)
    failed = isOpen()
    store.getState().status.setDbSaveStatus("error")
    return false
  }
}

/**
 * Schedules a debounced project save (longer for large catalogs) and marks the save status as saving.
 * @param immediate - Save right away instead of debouncing.
 */
export function scheduleProjectSave(immediate = false): void {
  if (!store || store.getState().catalog.readOnly) return
  cancelPending()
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
    cancelPending()
    void persistNow()
  }
}
