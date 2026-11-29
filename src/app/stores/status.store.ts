import { t } from "@/shared/i18n"
import { requestOperationCancel } from "@/shared/services/operation-cancel.service"
import type { SliceCreator } from "./types/slice.types"
import type { StatusSlice } from "./types/stores.types"

/**
 * The status slice: running operations with progress, and the project save status.
 * @param set - Zustand (immer) state setter.
 * @returns The status slice.
 */
export const createStatusSlice: SliceCreator<StatusSlice> = set => ({
  operations: [],
  dbSaveStatus: "idle",
  externalDbChange: false,

  startOperation: (id, label) =>
    set(s => {
      const existing = s.status.operations.find(op => op.id === id)
      if (existing) {
        existing.label = label
        existing.progress = 0
        existing.state = "running"
        existing.error = undefined
      } else {
        s.status.operations.push({ id, label, progress: 0, state: "running" })
      }
    }),

  updateOperation: (id, progress, label, detail) =>
    set(s => {
      const op = s.status.operations.find(op => op.id === id)
      if (!op) return
      op.progress = progress
      if (label !== undefined) op.label = label
      if (detail !== undefined) op.detail = detail
    }),

  completeOperation: id =>
    set(s => {
      const op = s.status.operations.find(op => op.id === id)
      if (op) {
        op.progress = 100
        op.state = "done"
      }
      // Keep the list small: only running ops, this one, and failures the user has not dismissed yet.
      s.status.operations = s.status.operations.filter(
        op => op.state === "running" || op.state === "error" || op.id === id
      )
    }),

  failOperation: (id, error) =>
    set(s => {
      const op = s.status.operations.find(op => op.id === id)
      if (op) {
        op.state = "error"
        op.error = error
      }
    }),

  dismissOperation: id =>
    set(s => {
      s.status.operations = s.status.operations.filter(op => op.id !== id)
    }),

  patchOperation: (id, patch) =>
    set(s => {
      const op = s.status.operations.find(op => op.id === id)
      if (op) Object.assign(op, patch)
    }),

  markCancellable: id =>
    set(s => {
      const op = s.status.operations.find(op => op.id === id)
      if (op) op.cancellable = true
    }),

  cancelOperation: id => {
    // Invoke the registered canceller outside the immer producer (it is a side
    // effect), then reflect the pending state in the label.
    requestOperationCancel(id)
    set(s => {
      const op = s.status.operations.find(op => op.id === id)
      if (op?.state === "running") {
        op.label = t("operation.cancelling")
        op.cancellable = false
      }
    })
  },

  setDbSaveStatus: status =>
    set(s => {
      s.status.dbSaveStatus = status
    }),

  setExternalDbChange: changed =>
    set(s => {
      s.status.externalDbChange = changed
    })
})
