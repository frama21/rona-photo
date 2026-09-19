/**
 * Debounced project persistence (TDD §6.3). Slices call scheduleProjectSave()
 * after mutations; the store registers itself here to avoid import cycles.
 */
import { storage } from "@shared/api/storage"
import { AUTOSAVE_DEBOUNCE_MS, DB_VERSION } from "@shared/config/constants"
import type { ProjectDB } from "@engine/domain/project-db"
import type { AppStore } from "./types"

type StoreApi = {
  getState: () => AppStore
}

let store: StoreApi | null = null
let pending: ReturnType<typeof setTimeout> | null = null
/** Resolves a directory-mode project's folder handle (registered by the catalog). */
let dirHandleResolver: ((projectId: string) => FileSystemDirectoryHandle | null) | null = null

export function registerStoreForSync(api: StoreApi): void {
  store = api
}

/**
 * Lets the catalog supply the folder handle for directory-mode projects, so
 * persistence can write `.lumen-db.json` into the folder without db-sync
 * importing the catalog (avoids a cycle).
 */
export function registerDirHandleResolver(fn: (projectId: string) => FileSystemDirectoryHandle | null): void {
  dirHandleResolver = fn
}

export function buildProjectDB(state: AppStore): ProjectDB | null {
  const c = state.catalog
  if (!c.projectId) return null
  return {
    version: DB_VERSION,
    id: c.projectId,
    name: c.projectName,
    createdAt: c.projectCreatedAt,
    updatedAt: new Date().toISOString(),
    settings: c.projectSettings,
    images: c.images,
    collections: c.collections,
    smartCollections: c.smartCollections,
    presets: c.presets,
    exportPresets: c.exportPresets,
    keywordSets: c.keywordSets,
    thumbSigs: c.thumbSigs
  }
}

async function persistNow(): Promise<void> {
  if (!store) return
  const state = store.getState()
  const db = buildProjectDB(state)
  if (!db) return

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
    store.getState().status.setDbSaveStatus("saved")
  } catch (err) {
    console.error("Project DB save failed:", err)
    store.getState().status.setDbSaveStatus("error")
  }
}

export function scheduleProjectSave(immediate = false): void {
  if (!store) return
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
  const delay =
    imageCount > 5000
      ? AUTOSAVE_DEBOUNCE_MS * 3
      : imageCount > 2000
        ? AUTOSAVE_DEBOUNCE_MS * 2
        : AUTOSAVE_DEBOUNCE_MS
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
