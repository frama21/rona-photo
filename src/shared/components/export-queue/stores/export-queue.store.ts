import { create } from "zustand"
import type { ExportQueueState } from "../types"
import { EMPTY_QUEUE } from "../constants"

/** The export queue sheet's view state: names and flags only, never the files or pixels. */
export const useExportQueueStore = create<ExportQueueState & { patch: (p: Partial<ExportQueueState>) => void }>(
  set => ({ ...EMPTY_QUEUE, patch: p => set(p) })
)
