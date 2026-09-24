/**
 * PWA update policy (SRS-PWA-002): a new service worker waits. It is applied when no project is open (Welcome — the next
 * project open then runs the new build) or when the user asks; while a project is open the UI only shows a notice, so
 * an update can never reload the page mid-edit. `apply` is the registered service worker's `updateSW(true)`.
 */
import type { StoreApi } from "zustand"
import type { AppStore } from "@shared/store"

export interface UpdateHost {
  getState: StoreApi<AppStore>["getState"]
  subscribe: StoreApi<AppStore>["subscribe"]
}

/**
 * Creates the controller that applies a waiting update when it is safe: no project open, or the user asked.
 * @param store - The app store (update and project state).
 * @param apply - Activates the new service worker and reloads.
 * @returns The handler to call when a new build is waiting.
 */
export function createUpdateController(store: UpdateHost, apply: () => void): { onNeedRefresh: () => void } {
  let applied = false
  /** Applies the update, at most once. */
  const applyOnce = () => {
    if (applied) return
    applied = true
    apply()
  }
  /** Applies the update if one is ready and it is safe now. */
  const evaluate = () => {
    const { ui, catalog } = store.getState()
    if (!ui.updateReady) return
    if (ui.updateApplyRequested || catalog.projectId === null) applyOnce()
  }
  store.subscribe(evaluate)
  return {
    onNeedRefresh: () => {
      store.getState().ui.setUpdateReady(true)
      evaluate()
    }
  }
}
