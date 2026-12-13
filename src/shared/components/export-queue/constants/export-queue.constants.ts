import type { ExportQueueState } from "../types/export-queue.types"

/** Initial (hidden) queue. */
export const EMPTY_QUEUE: ExportQueueState = {
  active: false,
  running: false,
  current: 0,
  total: 0,
  progress: 0,
  label: "",
  ready: [],
  failed: [],
  retryable: false,
  storageTight: false,
  usageMB: null
}
