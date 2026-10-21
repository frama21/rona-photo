/** A finished export waiting to be shared or saved (the file itself stays in the queue service, never in state). */
export interface ReadyExport {
  id: string
  fileName: string
  /** Shared or downloaded at least once. */
  delivered: boolean
}

/** A photo that failed, with its translated reason. */
export interface FailedExport {
  fileName: string
  reason: string
  /** The photo, so the batch can be retried. */
  imageId: string
}

/** What the export queue sheet shows. */
export interface ExportQueueState {
  /** A batch is running or has results to deliver. */
  active: boolean
  running: boolean
  current: number
  total: number
  /** 0–100 for the whole batch. */
  progress: number
  label: string
  ready: ReadyExport[]
  failed: FailedExport[]
  /** A "Retry failed" is available for this batch (the export module registered how). */
  retryable: boolean
  /** Free OPFS space is short (show usage). */
  storageTight: boolean
  usageMB: number | null
}

/** How delivering one file ended. */
export type DeliveryOutcome = "shared" | "downloaded" | "cancelled"
