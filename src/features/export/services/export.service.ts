/**
 * Export pipeline (PRD L5): full-resolution render through the same WebGL
 * pipeline as the preview, resize, watermark, encode (JPEG/PNG/TIFF),
 * template naming, queued batch processing with progress.
 */

import { storage } from "@/core/storage/services"
import { ensureHandlePermission, supportsFileSystemAccess } from "@/core/storage/helpers"
import { downloadBlob, notifyIfHidden, pickDirectory, uuid } from "@/shared/helpers"
import {
  clearExportRunning,
  finishExportTrace,
  holdScreenAwake,
  markExportRunning,
  recordExportPhase,
  registerOperationCancel,
  releaseScreenAwake,
  startExportTrace,
  unregisterOperationCancel
} from "@/shared/services"
import type { ImageRecord } from "@/core/entities/image-record"
import type { ExportSettings } from "@/core/entities/preset"
import {
  loadMaskBitmap,
  getLutForSettings,
  grainSeedFor,
  getOriginalBlob,
  getProjectDirHandle,
  recordExportedFile
} from "@/shared/services/catalog"
import type { ExportRunHooks, PhotoExportJob, PhotoSources } from "@/core/export/types"
import { exportAhead, inExportTurn, openExportSite, runExportBatch } from "@/core/export/services"
import { EXPORT_OUT_DIR } from "@/core/storage/constants"
import { exportPhotoInWorker, disposeExportWorker } from "./export-worker-client.service"
import { loadWatermarkBlob } from "./export-watermark.service"
import { recordPhotoFailure } from "./export-failure.service"
import { ensurePhotoMatch } from "@/features/export/helpers/export-match.helpers"
import { exportDeviceLimits, readMainThreadHints } from "@/features/export/helpers/export-hints.helpers"
import { etaLabel } from "@/features/export/helpers/export-eta.helpers"
import { t } from "@/shared/i18n"
import { announce } from "@/shared/components/a11y"
import {
  addReadyExport,
  beginExportQueue,
  finishExportQueue,
  updateExportQueue
} from "@/shared/components/export-queue"
import { effectiveExportSettings } from "@/features/export/helpers/export-limits.helpers"
import { advanceCheckpoint, writeExportCheckpoint } from "./export-checkpoint.service"
import type { ExportBatch, ExportCheckpoint, ExportDestination, ExportResult } from "@/features/export/types"
import { useAppStore } from "@/app/stores"
import { DOWNLOADS, LAST_EXPORT_DIR_KEY, LAST_SETTINGS_KEY } from "@/features/export/constants"

export { buildFileName, canCopyOriginalExif } from "@/core/export/helpers"

/**
 * The settings of the last export, remembered across sessions.
 * @returns The settings, or null.
 */
export async function getLastExportSettings(): Promise<ExportSettings | null> {
  return (await storage.kv.get<ExportSettings>(LAST_SETTINGS_KEY)) ?? null
}

/**
 * Opens the folder picker and remembers the choice for next time.
 * @returns The chosen folder, or null when cancelled.
 */
export async function pickExportFolder(): Promise<FileSystemDirectoryHandle | null> {
  const handle = await pickDirectory("readwrite")
  if (handle) await storage.kv.set(LAST_EXPORT_DIR_KEY, handle)
  return handle
}

/**
 * The folder used by the previous export, if the browser still has it.
 * @returns The folder handle, or null.
 */
export async function getLastExportFolder(): Promise<FileSystemDirectoryHandle | null> {
  return (await storage.kv.get<FileSystemDirectoryHandle>(LAST_EXPORT_DIR_KEY)) ?? null
}

/**
 * Whether exports can go to a chosen folder (File System Access API).
 * @returns True when supported.
 */
export function canPickExportFolder(): boolean {
  return supportsFileSystemAccess()
}

/**
 * Deletes an OPFS export output (after its download has been handed to the browser).
 * @param jobId - The batch.
 * @param fileName - The file.
 */
async function removeOpfsOutput(jobId: string, fileName: string): Promise<void> {
  try {
    const out = await (await navigator.storage.getDirectory()).getDirectoryHandle(EXPORT_OUT_DIR)
    const dir = await out.getDirectoryHandle(jobId)
    await dir.removeEntry(fileName)
  } catch {
    // Already gone; startup cleanup catches anything left.
  }
}

/**
 * Whether the project the batch came from is still the open one.
 * @param batch - The batch.
 * @returns False once it was closed or switched.
 */
const isOpen = (batch: ExportBatch): boolean => useAppStore.getState().catalog.projectId === batch.projectId

/**
 * Links a file written inside the project folder to its original in the shared catalog (best effort, never throws).
 * @param batch - The batch.
 * @param image - The photo.
 * @param path - The file's path in the project folder, or null when it went elsewhere.
 */
async function linkToOriginal(batch: ExportBatch, image: ImageRecord, path: string | null): Promise<void> {
  const { projectRoot } = batch.site
  if (!projectRoot || path === null) return
  // Marks changed during the export are used; a photo removed meanwhile stays out of the catalog.
  const live = isOpen(batch) ? useAppStore.getState().catalog.images.find(x => x.id === image.id) : image
  if (live) await recordExportedFile(projectRoot, path, live)
}

/**
 * Asks for folder permission once, before rendering anything: a mid-batch permission prompt (or a denial after 20
 * renders) is wasted work.
 * @param destination - The destination.
 */
async function ensureFolderWritable(destination: ExportDestination): Promise<void> {
  if (destination.kind !== "folder") return
  if (!destination.directory) throw new Error("Choose a destination folder first")
  const granted = await ensureHandlePermission(destination.directory, "readwrite")
  if (!granted) throw new Error("Permission to write to that folder was denied")
}

/**
 * Hands a finished file to its destination: the share queue, or a download from OPFS (a folder write is already done).
 * @param batch - The batch.
 * @param file - The finished file.
 * @param fileName - Its name.
 * @param target - Where the worker wrote it.
 */
function deliverOutput(batch: ExportBatch, file: Blob, fileName: string, target: PhotoExportJob["target"]): void {
  if (batch.share) {
    addReadyExport(batch.jobId, file as File)
  } else if (target.kind === "opfs") {
    downloadBlob(file, fileName)
    // The browser reads the download from the OPFS-backed file; delete it once that has surely started.
    setTimeout(() => void removeOpfsOutput(batch.jobId, fileName), 60_000)
  }
}

/**
 * Status bar: photo k of N plus this photo's band progress, with an ETA from the measured throughput.
 * @param batch - The batch.
 * @param i - The photo's index.
 * @param fraction - How much of this photo is done (0–1).
 */
function reportProgress(batch: ExportBatch, i: number, fraction: number): void {
  const total = batch.images.length
  const done = i + fraction
  const pct = Math.round((done / total) * 100)
  const label = etaLabel(i + 1, total, done, performance.now() - batch.startedAt)
  useAppStore.getState().status.updateOperation(batch.opId, pct, label)
  if (batch.share) updateExportQueue(i + 1, pct, label)
}

/**
 * Ends a batch: releases its resources and, if opted in, notifies when the tab was hidden.
 * @param batch - The batch.
 */
function finishBatch(batch: ExportBatch): void {
  const { result } = batch
  clearExportRunning()
  releaseScreenAwake()
  if (batch.share) finishExportQueue()
  // A cancelled batch is over; a paused one keeps its checkpoint for "Resume".
  if (!result.paused) writeExportCheckpoint(null)

  // Opt-in system notification for a batch that finished while the tab was hidden.
  if (useAppStore.getState().ui.notifyOnExport && result.exported > 0) {
    notifyIfHidden(
      t("export.notify.title"),
      t("export.notify.body", { count: result.exported, failed: result.failed.length })
    )
  }
}

/**
 * Where the engine finds what a photo's job needs, in the batch's own project.
 * @param batch - The batch.
 * @returns The sources.
 */
function photoSources(batch: ExportBatch): PhotoSources {
  const { projectId, settings } = batch
  return {
    original: image => getOriginalBlob(image, projectId),
    maskBitmap: ref => loadMaskBitmap(ref, projectId),
    lut: edit => getLutForSettings(edit, projectId),
    watermark: () => loadWatermarkBlob(settings.watermark, projectId),
    grainSeed: grainSeedFor
  }
}

/**
 * What the engine asks of the app during a batch: the worker, delivery, progress, announcements and traces.
 * @param batch - The batch.
 * @param advance - Takes a finished photo off the checkpoint.
 * @returns The hooks.
 */
function batchHooks(batch: ExportBatch, advance: ExportRunHooks["advance"]): ExportRunHooks {
  const { images, settings, jobId, signal } = batch
  return {
    exportPhoto: exportPhotoInWorker,
    dispose: disposeExportWorker,
    // A project left meanwhile has no store to fit the match in: the photo goes out as the batch holds it.
    prepare: async image =>
      isOpen(batch) ? ensurePhotoMatch(image, () => signal.aborted) : { image, missing: false },
    trace: (image, i) => {
      const trace = startExportTrace({
        jobId,
        index: i + 1,
        megapixels: (image.dimensions.width * image.dimensions.height) / 1e6,
        format: `${settings.format}${settings.bitDepth === 16 ? "16" : ""}`
      })
      return {
        record: event => recordExportPhase(trace, event),
        finish: outcome => finishExportTrace(trace, outcome)
      }
    },
    progress: (i, fraction) => reportProgress(batch, i, fraction),
    deliver: async (file, path, target, image, inProject) => {
      deliverOutput(batch, file, path, target)
      await linkToOriginal(batch, image, inProject)
    },
    done: i => announce(t("export.announce.photo-done", { current: i + 1, total: images.length })),
    failed: (image, err, sequence) => recordPhotoFailure(batch, image, err, sequence),
    advance
  }
}

/**
 * Exports the given images sequentially with progress reporting (FR-EXP-003), after the exports asked for before them.
 * The destination is resolved once up-front — never per file. Photos, project and settings are the ones of the call:
 * edits, or another project, do not change an export that is on its way.
 * @param images - The photos to export.
 * @param chosen - The export settings as chosen (a preset may ask for more than this device exports).
 * @param destination - Downloads, a folder, next to the originals, or the share queue.
 * @param resumeJobId - The interrupted batch being resumed (keeps its id, trace and finished files).
 * @param sequenceOf - `{Sequence}` numbers fixed by an earlier run, so a retry keeps each photo's file name.
 * @param taken - Files an earlier run of the batch wrote: they are not written over.
 * @returns How many exported, which failed, and whether it was cancelled or paused.
 */
export async function exportImages(
  images: ImageRecord[],
  chosen: ExportSettings,
  destination: ExportDestination = DOWNLOADS,
  resumeJobId?: string,
  sequenceOf?: ReadonlyMap<string, number>,
  taken: readonly string[] = []
): Promise<ExportResult> {
  const { status, catalog } = useAppStore.getState()
  const result: ExportResult = { exported: 0, failed: [], cancelled: false, written: [] }
  const projectId = catalog.projectId
  if (images.length === 0 || !projectId) return result
  const photos = catalog.images
  const jobId = resumeJobId ?? uuid()
  const opId = `export-${uuid()}`
  const controller = new AbortController()
  await ensureFolderWritable(destination)

  const first = t("export.progress.photo", { current: 1, total: images.length })
  status.startOperation(opId, exportAhead() ? t("export.progress.waiting", { count: images.length }) : first)
  registerOperationCancel(opId, () => controller.abort())
  status.markCancellable(opId)
  try {
    return await inExportTurn(async () => {
      if (controller.signal.aborted) return { ...result, cancelled: true }
      const site = await openExportSite(destination, getProjectDirHandle(projectId), photos, taken)
      status.updateOperation(opId, 0, first)
      await runBatch(
        {
          images,
          projectId,
          site,
          // What this device exports (PNG → JPEG 100, 16 → 8 bit on phones); the saved preset is left as it is.
          settings: effectiveExportSettings(chosen, exportDeviceLimits()).settings,
          destination,
          jobId,
          opId,
          share: destination.kind === "share",
          signal: controller.signal,
          startedAt: performance.now(),
          result,
          sequenceOf
        },
        chosen,
        () => controller.abort()
      )
      return result
    })
  } finally {
    unregisterOperationCancel(opId)
    useAppStore.getState().status.completeOperation(opId)
  }
}

/**
 * Runs one batch when its turn comes (see `exportImages`).
 * @param batch - The batch; its result is filled in.
 * @param chosen - The settings as chosen, remembered for next time and for a resume.
 * @param cancel - Stops the batch (the share sheet's button).
 */
async function runBatch(batch: ExportBatch, chosen: ExportSettings, cancel: () => void): Promise<void> {
  const { images, jobId, result, share, site, destination } = batch
  await storage.kv.set(LAST_SETTINGS_KEY, chosen)
  markExportRunning(jobId, images.length)
  let checkpoint: ExportCheckpoint | null = {
    jobId,
    remaining: images.map(i => i.id),
    total: images.length,
    settings: chosen,
    destinationKind: destination.kind,
    written: [...site.taken]
  }
  writeExportCheckpoint(checkpoint)
  holdScreenAwake()
  if (share)
    beginExportQueue(images.length, t("export.progress.photo", { current: 1, total: images.length }), cancel)
  announce(t("export.announce.started", { count: images.length }))
  /**
   * Takes a photo off the checkpoint.
   * @param imageId - The finished photo.
   */
  const advance = (imageId: string): void => {
    checkpoint = checkpoint && advanceCheckpoint(checkpoint, imageId)
    if (checkpoint) checkpoint = { ...checkpoint, written: [...site.taken] }
    writeExportCheckpoint(checkpoint)
  }
  try {
    const run = {
      ...batch,
      gpuBackend: useAppStore.getState().ui.gpuBackend,
      hints: readMainThreadHints(),
      sources: photoSources(batch)
    }
    await runExportBatch(run, batchHooks(batch, advance))
    if (result.paused) result.resume = checkpoint ?? undefined
  } finally {
    finishBatch(batch)
  }
}
