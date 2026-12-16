/**
 * Wires the app store to the project saver of core/project: the store knows nothing about saving, this module
 * subscribes to it and hands every change of the open project to the engine.
 */
import { persistedProjectChanged as projectChanged } from "@/core/project/helpers"
import { createProjectSaver } from "@/core/project/services"
import type { CatalogMirror, DbWatch } from "@/core/project/types"
import { AUTOSAVE_DEBOUNCE_MS } from "@/app/config"
import type { AppStore } from "@/app/stores"
import type { PersistedStore } from "../types"

let store: PersistedStore | null = null

const saver = createProjectSaver({
  current: () => store?.getState().catalog ?? null,
  setSaveStatus: status => store?.getState().status.setDbSaveStatus(status),
  setExternalChange: changed => store?.getState().status.setExternalDbChange(changed),
  debounceMs: AUTOSAVE_DEBOUNCE_MS
})

/**
 * Lets the catalog supply the database watch, without persistence importing it back.
 * @param w - The watch.
 */
export function registerDbWatch(w: DbWatch): void {
  saver.registerDbWatch(w)
}

/**
 * Stops or resumes saving the open project (the external-change banner holds it until the user chooses).
 * @param held - True to hold every write.
 */
export function holdAutosave(held: boolean): void {
  saver.hold(held)
}

/**
 * Whether the open project has changes that are not on disk yet: waiting, being written, refused or failed.
 * @returns True when loading another version would drop something.
 */
export const hasUnsavedChanges = (): boolean => saver.hasUnsavedChanges()

/**
 * Waits for the writes this tab has started.
 * @returns Resolves when the last of them ended.
 */
export const whenSaved = (): Promise<void> => saver.whenSaved()

/**
 * Puts a project into the store without taking its contents for an edit. A save still waiting for the version it
 * replaces is dropped.
 * @param load - Sets the store.
 */
export function loadWithoutSaving(load: () => void): void {
  saver.loadWithoutSaving(load)
}

/**
 * Lets the catalog register its mirror without persistence importing it back.
 * @param fn - Writes the shared data of the open project into the catalog; it never throws.
 */
export function registerCatalogSync(fn: CatalogMirror): void {
  saver.registerCatalogSync(fn)
}

/**
 * Lets the catalog supply the folder handle for directory-mode projects without persistence importing it back.
 * @param fn - Maps a project id to its bound folder handle, or null when it is not reachable.
 */
export function registerDirHandleResolver(fn: (projectId: string) => FileSystemDirectoryHandle | null): void {
  saver.registerDirHandleResolver(fn)
}

/**
 * True when a persisted part of the *same* project changed (opening/closing a project is not an edit).
 * @param state - The store state after the change.
 * @param prev - The store state before the change.
 * @returns Whether the change needs saving.
 */
export function persistedProjectChanged(state: AppStore, prev: AppStore): boolean {
  return projectChanged(state.catalog, prev.catalog)
}

/**
 * Starts saving `api`'s open project. Returns the unsubscribe function.
 * @param api - The app store to watch and save from.
 * @returns A function that stops watching the store.
 */
export function startPersistence(api: PersistedStore): () => void {
  store = api
  saver.start(api.getState().catalog)
  return api.subscribe((state, prev) => saver.changed(state.catalog, prev.catalog))
}

/**
 * Schedules a debounced project save (longer for large catalogs) and marks the save status as saving.
 * @param immediate - Save right away instead of debouncing.
 */
export function scheduleProjectSave(immediate = false): void {
  saver.schedule(immediate)
}

/** Flush pending writes (called on beforeunload / project close). */
export function flushProjectSave(): void {
  saver.flush()
}
