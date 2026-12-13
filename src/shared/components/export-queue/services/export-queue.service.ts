import { downloadBlob } from "@/core/storage/helpers/filesystem-api.helpers"
import { EXPORT_OUT_DIR } from "@/core/storage/constants/export-scratch.constants"
import { useExportQueueStore } from "../stores/export-queue.store"
import { EMPTY_QUEUE } from "../constants/export-queue.constants"
import type { DeliveryOutcome } from "../types/export-queue.types"

/** The finished files by id (OPFS-backed `File`s: the browser keeps them on disk). */
const files = new Map<string, { file: File; jobId: string }>()
let onCancel: (() => void) | null = null
let onRetry: (() => void) | null = null

/**
 * Starts showing a batch whose files are delivered one by one with the share sheet (mobile).
 * @param total - Photos in the batch.
 * @param label - Initial progress label.
 * @param cancel - Stops the batch.
 */
export function beginExportQueue(total: number, label: string, cancel: () => void): void {
  onCancel = cancel
  onRetry = null
  const s = useExportQueueStore.getState()
  // Files from an earlier (resumed) run of the batch stay shareable.
  s.patch({ ...EMPTY_QUEUE, ready: s.ready, active: true, running: true, total, label })
}

/**
 * Updates the batch progress.
 * @param current - Photo being exported (1-based).
 * @param progress - Whole-batch progress, 0–100.
 * @param label - The status text (with ETA).
 */
export function updateExportQueue(current: number, progress: number, label: string): void {
  useExportQueueStore.getState().patch({ current, progress, label })
}

/**
 * Adds a finished file to the ready list.
 * @param jobId - The batch (for OPFS cleanup).
 * @param file - The finished, OPFS-backed file.
 */
export function addReadyExport(jobId: string, file: File): void {
  const id = `${jobId}/${file.name}`
  files.set(id, { file, jobId })
  const s = useExportQueueStore.getState()
  s.patch({ ready: [...s.ready.filter(r => r.id !== id), { id, fileName: file.name, delivered: false }] })
}

/**
 * Lists a failed photo.
 * @param fileName - The photo's name.
 * @param reason - Translated reason.
 * @param imageId - The photo.
 */
export function addFailedExport(fileName: string, reason: string, imageId: string): void {
  const s = useExportQueueStore.getState()
  s.patch({ failed: [...s.failed, { fileName, reason, imageId }] })
}

/**
 * Lets the sheet offer "Retry failed" for the batch that just ended (the export module says how).
 * @param retry - Re-exports the failed photos, or null when there is nothing to retry.
 */
export function setExportRetry(retry: (() => void) | null): void {
  onRetry = retry
  useExportQueueStore.getState().patch({ retryable: retry !== null })
}

/** Runs the registered retry (the sheet's button). */
export function retryExportQueue(): void {
  onRetry?.()
}

/** Marks the batch finished (the sheet stays until every file is delivered or it is dismissed). */
export function finishExportQueue(): void {
  onCancel = null
  const s = useExportQueueStore.getState()
  s.patch({ running: false, progress: 100, active: s.ready.length > 0 || s.failed.length > 0 })
  void refreshStorageUsage()
}

/** Cancels the running batch (the current photo's partial file is deleted by the pipeline). */
export function cancelExportQueue(): void {
  onCancel?.()
}

/**
 * Shows OPFS usage when free space is tight (over 80 % of the quota).
 */
async function refreshStorageUsage(): Promise<void> {
  const est = await navigator.storage?.estimate?.().catch(() => undefined)
  if (!est?.quota || est.usage === undefined) return
  useExportQueueStore.getState().patch({
    storageTight: est.usage / est.quota > 0.8,
    usageMB: Math.round(est.usage / 1048576)
  })
}

/**
 * Deletes one output file from OPFS.
 * @param jobId - Its batch.
 * @param fileName - Its name.
 */
async function removeOutput(jobId: string, fileName: string): Promise<void> {
  try {
    const out = await (await navigator.storage.getDirectory()).getDirectoryHandle(EXPORT_OUT_DIR)
    await (await out.getDirectoryHandle(jobId)).removeEntry(fileName)
  } catch {
    // Already gone; startup cleanup catches anything left.
  }
}

/**
 * Shares one file through the system share sheet (iOS: "Save Image" to Photos; Android: save/share targets), or
 * downloads it when this browser cannot share files. Must run inside the click handler: `navigator.share` needs the
 * user's gesture, so nothing is awaited before it. A cancelled share sheet is not an error.
 * @param id - The ready file's id.
 * @returns How it ended.
 */
export async function deliverExport(id: string): Promise<DeliveryOutcome> {
  const entry = files.get(id)
  if (!entry) return "cancelled"
  const { file, jobId } = entry
  let outcome: DeliveryOutcome = "downloaded"
  if (typeof navigator.canShare === "function" && navigator.canShare({ files: [file] })) {
    try {
      await navigator.share({ files: [file] })
      outcome = "shared"
    } catch (err) {
      if ((err as Error).name === "AbortError") return "cancelled"
      downloadBlob(file, file.name) // share refused (e.g. NotAllowedError): fall back to a download
    }
  } else downloadBlob(file, file.name)
  const s = useExportQueueStore.getState()
  s.patch({ ready: s.ready.map(r => (r.id === id ? { ...r, delivered: true } : r)) })
  // A download reads the file after this returns; delete it once that has surely started.
  setTimeout(() => void removeOutput(jobId, file.name), outcome === "shared" ? 0 : 60_000)
  files.delete(id)
  return outcome
}

/** Hides the sheet and deletes every undelivered output. */
export function dismissExportQueue(): void {
  for (const [, { file, jobId }] of files) void removeOutput(jobId, file.name)
  files.clear()
  onCancel = null
  useExportQueueStore.getState().patch({ ...EMPTY_QUEUE })
}
