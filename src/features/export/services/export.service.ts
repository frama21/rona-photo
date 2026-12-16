/**
 * Export pipeline (PRD L5): full-resolution render through the same WebGL
 * pipeline as the preview, resize, watermark, encode (JPEG/PNG/TIFF),
 * template naming, queued batch processing with progress.
 */

import { storage } from "@/core/storage/services"
import {
  downloadBlob,
  ensureHandlePermission,
  pickDirectory,
  supportsFileSystemAccess
} from "@/core/storage/helpers"
import { serialQueue } from "@/core/helpers"
import { notifyIfHidden, uuid } from "@/shared/helpers"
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
import type { ImageRecord } from "@/shared/entities/image-record"
import type { ExportSettings } from "@/shared/entities/preset"
import type { ExifWriteSource } from "@/core/codecs/exif/types"
import {
  loadMaskBitmap,
  getLutForSettings,
  grainSeedFor,
  getOriginalBlob,
  getProjectDirHandle,
  recordExportedFile
} from "@/shared/services/catalog"
import type { PhotoExportJob, SourceFormat } from "@/core/export/types"
import { EXPORT_OUT_DIR } from "@/core/storage/constants"
import { exportPhotoInWorker, disposeExportWorker } from "./export-worker-client.service"
import { openExportSite, resolveTarget } from "./export-target.service"
import { loadWatermarkBlob } from "./export-watermark.service"
import { ExportPhotoError } from "./export-photo-error.service"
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
import { safeName } from "@/features/export/helpers/naming-token.helpers"
import { advanceCheckpoint, writeExportCheckpoint } from "./export-checkpoint.service"
import type { ExportBatch, ExportCheckpoint, ExportDestination, ExportResult } from "@/features/export/types"
import { useAppStore } from "@/app/stores"
import { DOWNLOADS, FILE_EXTENSIONS, LAST_EXPORT_DIR_KEY, LAST_SETTINGS_KEY } from "@/features/export/constants"

/**
 * Whether the original file's Exif/APP1 bytes can be copied into the export verbatim, instead of synthesising a fresh
 * block. Only true for JPEG→JPEG in "All" mode, and only with `includeLocation` on: the original's bytes carry GPS
 * whenever the source photo has it, and there is no cheap way to strip just that from an opaque byte copy — so when
 * location must be omitted (the default, SRS-NFR-017), the synthesised path is used instead, which already honours it.
 * @param settings - Format, metadata mode and location option.
 * @param sourceMimeType - The original's MIME type.
 * @returns True when the original EXIF can be copied.
 */
export function canCopyOriginalExif(
  settings: Pick<ExportSettings, "format" | "metadata" | "includeLocation">,
  sourceMimeType: string
): boolean {
  return (
    settings.format === "jpeg" &&
    settings.metadata === "all" &&
    settings.includeLocation &&
    sourceMimeType === "image/jpeg"
  )
}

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
 * The export file name from a template: `{OriginalName}`, `{Sequence}`, `{Date}`, plus the format's extension.
 * @param template - The naming template.
 * @param image - The photo.
 * @param sequence - Its position in the batch.
 * @param format - The export format.
 * @returns The file name.
 */
export function buildFileName(
  template: string,
  image: ImageRecord,
  sequence: number,
  format: ExportSettings["format"]
): string {
  // The photo's name comes from the project database (untrusted): it must stay one file name, never a path.
  const base = safeName(image.fileName.replace(/\.[^.]+$/, ""))
  const date = new Date().toISOString().slice(0, 10)
  const name =
    template
      .replaceAll("{OriginalName}", base)
      .replaceAll("{Sequence}", String(sequence).padStart(3, "0"))
      .replaceAll("{Date}", date)
      .trim() || base
  return `${safeName(name)}.${FILE_EXTENSIONS[format] ?? "png"}`
}

/**
 * The cached preview used when the original is unreachable — for RAW the demosaiced one the Develop view showed, so
 * the export still matches what the user saw (just at preview resolution).
 * @param image - The photo.
 * @param projectId - The project it belongs to.
 * @returns The preview, or null.
 */
async function loadPreviewFallback(image: ImageRecord, projectId: string): Promise<Blob | null> {
  const name = image.isRaw ? `${image.id}-demosaic.jpg` : `${image.id}.jpg`
  return (
    (await storage.readAsset(projectId, "previews", name, "preview")) ??
    (await storage.readAsset(projectId, "previews", `${image.id}.jpg`, "preview"))
  )
}

/**
 * How the worker should decode the source.
 * @param image - The photo.
 * @param hasOriginal - Whether the original file (not a preview) is the source.
 * @returns The source format.
 */
function sourceFormatFor(image: ImageRecord, hasOriginal: boolean): SourceFormat {
  if (hasOriginal && image.enhanced) return "enhanced-dng"
  if (hasOriginal && image.isRaw) return "raw"
  return "image"
}

/**
 * Loads the bitmaps of the photo's AI masks.
 * @param image - The photo.
 * @param projectId - The project it belongs to.
 * @returns One bitmap per AI mask that has one.
 */
async function loadAiMaskBitmaps(
  image: ImageRecord,
  projectId: string
): Promise<Array<{ id: string; bitmap: ImageBitmap }>> {
  const bitmaps: Array<{ id: string; bitmap: ImageBitmap }> = []
  for (const mask of image.masks) {
    if (mask.kind.startsWith("ai-") && "bitmapRef" in mask && mask.bitmapRef) {
      const bmp = await loadMaskBitmap(mask.bitmapRef, projectId)
      if (bmp) bitmaps.push({ id: mask.id, bitmap: bmp })
    }
  }
  return bitmaps
}

/**
 * The metadata to write into the export.
 * @param image - The photo.
 * @param settings - The export settings.
 * @returns The Exif source, or null when metadata is off.
 */
function exifSourceFor(image: ImageRecord, settings: ExportSettings): ExifWriteSource | null {
  if (settings.metadata === "none") return null
  return {
    exif: image.exif,
    metadata: image.metadata,
    mode: settings.metadata === "copyright" ? "copyright" : "all",
    includeLocation: settings.includeLocation
  }
}

/**
 * Everything the worker needs for one photo, gathered on the main thread without decoding anything: the source file
 * itself (decoded in the worker, straight into its tile cache), masks, LUT, watermark and metadata. AI-mask bitmaps
 * are transferred; blobs are cloned (a Blob clone shares its data).
 * @param image - The photo.
 * @param batch - The batch: its settings, id and the project the photo belongs to.
 * @param target - Where the file goes.
 * @returns The job and the objects to transfer.
 */
async function buildPhotoJob(
  image: ImageRecord,
  batch: ExportBatch,
  target: PhotoExportJob["target"]
): Promise<{ job: PhotoExportJob; transfer: Transferable[] }> {
  const { settings, jobId, projectId } = batch
  const original = await getOriginalBlob(image, projectId)
  const source = original ?? (await loadPreviewFallback(image, projectId))
  if (!source) throw new ExportPhotoError("decode")
  const aiMaskBitmaps = await loadAiMaskBitmaps(image, projectId)
  const job: PhotoExportJob = {
    jobId,
    imageId: image.id,
    source,
    sourceName: original ? image.fileName : `${image.id}.jpg`,
    sourceFormat: sourceFormatFor(image, original !== null),
    sourceWidth: image.dimensions.width,
    sourceHeight: image.dimensions.height,
    editSettings: image.editSettings,
    masks: image.masks,
    aiMaskBitmaps,
    lut: await getLutForSettings(image.editSettings, projectId),
    watermarkBlob: await loadWatermarkBlob(settings.watermark, projectId),
    settings,
    grainSeed: grainSeedFor(image),
    originalForExif: canCopyOriginalExif(settings, image.mimeType) && original ? original : null,
    exifSource: exifSourceFor(image, settings),
    gpuBackend: useAppStore.getState().ui.gpuBackend,
    sourcePpi: image.exif.ppi,
    hints: readMainThreadHints(),
    target
  }
  return { job, transfer: aiMaskBitmaps.map(m => m.bitmap) }
}

/** One export at a time: they share the worker, the checkpoint and the share sheet. */
const inTurn = serialQueue()
/** Exports that run or wait. */
let exporting = 0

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
 * Exports one photo of the batch.
 * @param batch - The batch.
 * @param i - The photo's index.
 * @returns True when the batch must pause.
 */
async function exportOnePhoto(batch: ExportBatch, i: number): Promise<boolean> {
  const { images, settings, result, jobId, signal } = batch
  const image = images[i]
  const sequence = batch.sequenceOf?.get(image.id) ?? i + 1
  const fileName = buildFileName(settings.namingTemplate, image, sequence, settings.format)
  const depthTag = settings.bitDepth === 16 ? "16" : ""
  const trace = startExportTrace({
    jobId,
    index: i + 1,
    megapixels: (image.dimensions.width * image.dimensions.height) / 1e6,
    format: `${settings.format}${depthTag}`
  })
  /**
   * Deletes this photo's partial file in the destination folder (set once the target exists).
   * @returns When done.
   */
  let remove: () => Promise<void> = async () => undefined
  /**
   * Stops the photo in the worker (set once it is there).
   * @returns Nothing.
   */
  let stop: () => void = () => undefined
  try {
    const { place, target, remove: removePartial } = await resolveTarget(batch.site, fileName, image)
    remove = removePartial
    // Guard (ADR-0032): the camera-look match is fitted first, so the file carries what Develop shows.
    const matched = isOpen(batch) ? await ensurePhotoMatch(image, () => signal.aborted) : { image, missing: false }
    if (matched.missing) {
      result.matchMissing = (result.matchMissing ?? 0) + 1
      recordExportPhase(trace, { phase: "prepare", at: 0, durationMs: 0, warning: "match-missing" })
    }
    const { job, transfer } = await buildPhotoJob(matched.image, batch, target)
    if (signal.aborted) throw new ExportPhotoError("cancelled")
    const run = exportPhotoInWorker(job, transfer, {
      onProgress: p => reportProgress(batch, i, p.band / p.bands),
      onPhase: e => recordExportPhase(trace, e)
    })
    stop = run.cancel
    signal.addEventListener("abort", stop)
    const out = await run.done
    const deliverStart = performance.now()
    deliverOutput(batch, out.file, place.path, target)
    result.written.push({ imageId: image.id, path: place.path, inProject: place.inProject })
    await linkToOriginal(batch, image, place.inProject)
    recordExportPhase(trace, { phase: "deliver", at: 0, durationMs: performance.now() - deliverStart })
    if (out.fromEmbeddedPreview) {
      result.embeddedPreview = (result.embeddedPreview ?? 0) + 1
      recordExportPhase(trace, { phase: "decode", at: 0, durationMs: 0, warning: "embedded-preview-source" })
    }
    if (out.backend === "cpu") {
      result.cpuFallback = (result.cpuFallback ?? 0) + 1
      recordExportPhase(trace, {
        phase: "render-band",
        at: 0,
        durationMs: 0,
        backend: "cpu",
        warning: "cpu-fallback"
      })
    }
    finishExportTrace(trace, "ok")
    result.exported++
    announce(t("export.announce.photo-done", { current: i + 1, total: images.length }))
    return false
  } catch (err) {
    const cancelled = err instanceof ExportPhotoError && err.code === "cancelled"
    await remove()
    if (!cancelled) recordExportPhase(trace, { phase: "prepare", at: 0, durationMs: 0, error: failureDetail(err) })
    finishExportTrace(trace, cancelled ? "cancelled" : "failed")
    if (!cancelled) return recordPhotoFailure(batch, image, err, sequence)
    result.cancelled = true
    return false
  } finally {
    signal.removeEventListener("abort", stop)
  }
}

/**
 * A short, file-name-free description of why a photo failed, for Copy diagnostics: the failure code plus the
 * underlying DOM error name (NotAllowedError, NotFoundError, QuotaExceededError…).
 * @param err - The error.
 * @returns For example "write NotAllowedError".
 */
function failureDetail(err: unknown): string {
  const code = err instanceof ExportPhotoError ? err.code : "unexpected"
  const cause = err instanceof ExportPhotoError ? err.cause : err
  const name = cause instanceof Error ? cause.name : ""
  return name && name !== "ExportPhotoError" ? `${code} ${name}` : code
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
  disposeExportWorker()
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
  status.startOperation(opId, exporting > 0 ? t("export.progress.waiting", { count: images.length }) : first)
  registerOperationCancel(opId, () => controller.abort())
  status.markCancellable(opId)
  exporting++
  try {
    return await inTurn(async () => {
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
    exporting--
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
  const { images, jobId, result, share, signal, site, destination } = batch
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
  try {
    for (let i = 0; i < images.length; i++) {
      if (signal.aborted) {
        result.cancelled = true
        break
      }
      if (await exportOnePhoto(batch, i)) {
        result.paused = true
        result.resume = checkpoint ?? undefined
        break
      }
      if (!result.cancelled) {
        checkpoint = checkpoint && advanceCheckpoint(checkpoint, images[i].id)
        if (checkpoint) checkpoint = { ...checkpoint, written: [...site.taken] }
        writeExportCheckpoint(checkpoint)
      }
      reportProgress(batch, i, 1)
    }
  } finally {
    finishBatch(batch)
  }
}
