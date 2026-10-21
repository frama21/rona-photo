import type { AppStore } from "../types/stores.types"

/**
 * Whether closing the tab now would lose something: a project write that has not landed (or failed), or a
 * user-started job (import, export, enhance) that is still running.
 * @param state - The store state.
 * @returns True when leaving the page should be confirmed.
 */
export function hasUnsavedWork(state: AppStore): boolean {
  const { dbSaveStatus, operations } = state.status
  return (
    dbSaveStatus === "saving" ||
    dbSaveStatus === "error" ||
    operations.some(op => op.state === "running" && op.cancellable)
  )
}
