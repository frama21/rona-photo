/**
 * Export pipeline (PRD L5): full-resolution render through the same WebGL
 * pipeline as the preview, resize, watermark, encode (JPEG/PNG/TIFF),
 * template naming, queued batch processing with progress.
 */

import { storage } from "@/core/storage/services/storage.service"
import {
  downloadBlob,
  ensureHandlePermission,
  fileHandleInDirectory,
  pickDirectory,
  supportsFileSystemAccess
} from "@/core/storage/helpers/filesystem-api.helpers"
import { uuid } from "@/shared/helpers/uuid.helpers"
import { notifyIfHidden } from "@/shared/helpers/notify.helpers"
import {
  clearExportRunning,
  finishExportTrace,
  markExportRunning,
  recordExportPhase,
  startExportTrace
} from "@/shared/services/export-trace.service"
import { registerOperationCancel, unregisterOperationCancel } from "@/shared/services/operation-cancel.service"
import type { ImageRecord } from "@/shared/entities/image-record"
import type { ExportSettings } from "@/shared/entities/preset"
import type { ExifWriteSource } from "@/core/codecs/exif/types/exif-writer.types"
import {
  loadMaskBitmap,
  getLutForSettings,
  grainSeedFor,
  getOriginalBlob,
  getProjectDirHandle,
  recordExportedFile
} from "@/shared/services/catalog"
import type { PhotoExportJob, SourceFormat } from "@/core/export/types/export-job.types"
import { EXPORT_OUT_DIR } from "@/core/storage/constants/export-scratch.constants"
import { exportPhotoInWorker, disposeExportWorker } from "./export-worker-client.service"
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
import { holdScreenAwake, releaseScreenAwake } from "@/shared/services/wake-lock.service"
import { effectiveExportSettings } from "@/features/export/helpers/export-limits.helpers"
import { safeName } from "@/features/export/helpers/naming-token.helpers"
import { advanceCheckpoint, writeExportCheckpoint } from "./export-checkpoint.service"
import type { ExportCheckpoint } from "@/features/export/types/export-checkpoint.types"
import { useAppStore } from "@/app/stores"
import type { ExportBatch, ExportResult, ExportDestination } from "@/features/export/types/export.types"
import {
  DOWNLOADS,
  FILE_EXTENSIONS,
  LAST_SETTINGS_KEY,
  LAST_EXPORT_DIR_KEY,
  WATERMARK_ASSET_KIND
} from "@/features/export/constants/export.constants"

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
 * Where one photo's file goes: a file handle in the chosen folder or next to the original (the worker streams into
 * it), or OPFS for downloads. Also returns how to delete a partial file if the photo fails, and, when the file lands
 * inside the project folder, that folder and the file's path in it (its catalog entry, E3-5).
 * @param fileName - The file name.
 * @param image - The photo (for next-to-original writes).
 * @param destination - Downloads, a folder, or next to the originals.
 * @returns The worker target and a remover for failures.
 */
async function resolveTarget(
  fileName: string,
  image: ImageRecord,
  destination: ExportDestination
): Promise<{
  target: PhotoExportJob["target"]
  remove: () => Promise<void>
  inProject: { root: FileSystemDirectoryHandle; path: string } | null
}> {
  let root: FileSystemDirectoryHandle | null = null
  let path = fileName
  const projectId = useAppStore.getState().catalog.projectId
  const projectRoot = projectId ? getProjectDirHandle(projectId) : null
  let inProject: { root: FileSystemDirectoryHandle; path: string } | null = null
  if (destination.kind === "folder" && destination.directory) {
    root = destination.directory
    // A chosen folder inside the project folder counts as in the project.
    const within = projectRoot ? await projectRoot.resolve(root).catch(() => null) : null
    if (projectRoot && within) inProject = { root: projectRoot, path: [...within, fileName].join("/") }
  } else if (destination.kind === "source") {
    root = projectRoot
    if (!root) throw new ExportPhotoError("write")
    // Land next to the original, keeping its subfolder
    const parent = image.relativePath.split("/").slice(0, -1).join("/")
    path = parent ? `${parent}/${fileName}` : fileName
    inProject = { root, path }
  }
  if (!root) return { target: { kind: "opfs", fileName }, remove: async () => undefined, inProject: null }
  const dirRoot = root
  const handle = await fileHandleInDirectory(dirRoot, path).catch((cause: unknown) => {
    throw new ExportPhotoError("write", { cause })
  })
  return {
    target: { kind: "handle", handle },
    inProject,
    remove: async () => {
      const parts = path.split("/")
      let dir = dirRoot
      for (const seg of parts.slice(0, -1)) dir = await dir.getDirectoryHandle(seg)
      await dir.removeEntry(parts.at(-1) ?? "").catch(() => undefined)
    }
  }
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

/** Session fallback when no project is open (logo can't be persisted then). */
const sessionWatermarks = new Map<string, Blob>()

/**
 * Stores an uploaded logo and returns the ref to keep in WatermarkSettings.
 * @param file - The logo image.
 * @returns The logo's reference.
 */
export async function saveWatermarkImage(file: Blob): Promise<string> {
  const ref = `watermark-${uuid()}.png`
  const projectId = useAppStore.getState().catalog.projectId
  if (projectId) {
    await storage.writeAsset(projectId, WATERMARK_ASSET_KIND, ref, file)
  } else {
    sessionWatermarks.set(ref, file)
  }
  return ref
}

/**
 * Loads a watermark logo from this session or the project.
 * @param ref - The logo's reference.
 * @returns The logo, or null.
 */
async function loadWatermarkImage(ref: string): Promise<Blob | null> {
  const session = sessionWatermarks.get(ref)
  if (session) return session
  const projectId = useAppStore.getState().catalog.projectId
  if (!projectId) return null
  return storage.readAsset(projectId, WATERMARK_ASSET_KIND, ref)
}

/**
 * Object URL for previewing the chosen logo in the export dialog.
 * @param ref - The logo's reference.
 * @returns The URL, or null.
 */
export async function watermarkImageUrl(ref: string): Promise<string | null> {
  const blob = await loadWatermarkImage(ref)
  return blob ? URL.createObjectURL(blob) : null
}

/**
 * The chosen logo itself, for the watermark preview (the preview draws it with the export's own code).
 * @param ref - The logo's reference.
 * @returns The logo, or null.
 */
export async function watermarkLogo(ref: string): Promise<Blob | null> {
  return loadWatermarkImage(ref)
}

/**
 * The cached preview used when the original is unreachable — for RAW the demosaiced one the Develop view showed, so
 * the export still matches what the user saw (just at preview resolution).
 * @param image - The photo.
 * @returns The preview, or null.
 */
async function loadPreviewFallback(image: ImageRecord): Promise<Blob | null> {
  const projectId = useAppStore.getState().catalog.projectId!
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
 * @returns One bitmap per AI mask that has one.
 */
async function loadAiMaskBitmaps(image: ImageRecord): Promise<Array<{ id: string; bitmap: ImageBitmap }>> {
  const bitmaps: Array<{ id: string; bitmap: ImageBitmap }> = []
  for (const mask of image.masks) {
    if (mask.kind.startsWith("ai-") && "bitmapRef" in mask && mask.bitmapRef) {
      const bmp = await loadMaskBitmap(mask.bitmapRef)
      if (bmp) bitmaps.push({ id: mask.id, bitmap: bmp })
    }
  }
  return bitmaps
}

/**
 * The logo of an enabled image watermark.
 * @param wm - The watermark settings.
 * @returns The logo, or null.
 */
async function loadWatermarkBlob(wm: ExportSettings["watermark"]): Promise<Blob | null> {
  if (!wm.enabled || (wm.kind ?? "text") !== "image" || !wm.imageRef) return null
  return loadWatermarkImage(wm.imageRef)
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
 * @param settings - The export settings.
 * @param jobId - The batch.
 * @param target - Where the file goes.
 * @returns The job and the objects to transfer.
 */
async function buildPhotoJob(
  image: ImageRecord,
  settings: ExportSettings,
  jobId: string,
  target: PhotoExportJob["target"]
): Promise<{ job: PhotoExportJob; transfer: Transferable[] }> {
  const original = await getOriginalBlob(image)
  const source = original ?? (await loadPreviewFallback(image))
  if (!source) throw new ExportPhotoError("decode")
  const aiMaskBitmaps = await loadAiMaskBitmaps(image)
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
    lut: await getLutForSettings(image.editSettings),
    watermarkBlob: await loadWatermarkBlob(settings.watermark),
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

let cancelRequested = false
let cancelCurrent: (() => void) | null = null

/** Stops the running export: aborts the current photo (its partial file is deleted) and skips the rest. */
function cancelExport(): void {
  cancelRequested = true
  cancelCurrent?.()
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
  const { images, settings, result, jobId } = batch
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
  try {
    const resolved = await resolveTarget(fileName, image, batch.destination)
    remove = resolved.remove
    // Guard (ADR-0032): the camera-look match is fitted first, so the file carries what Develop shows.
    const matched = await ensurePhotoMatch(image, () => cancelRequested)
    if (cancelRequested) throw new ExportPhotoError("cancelled")
    if (matched.missing) {
      result.matchMissing = (result.matchMissing ?? 0) + 1
      recordExportPhase(trace, { phase: "prepare", at: 0, durationMs: 0, warning: "match-missing" })
    }
    const { job, transfer } = await buildPhotoJob(matched.image, settings, jobId, resolved.target)
    const run = exportPhotoInWorker(job, transfer, {
      onProgress: p => reportProgress(batch, i, p.band / p.bands),
      onPhase: e => recordExportPhase(trace, e)
    })
    cancelCurrent = run.cancel
    const out = await run.done
    const deliverStart = performance.now()
    deliverOutput(batch, out.file, fileName, resolved.target)
    // Written inside the project folder: its catalog entry links back to the original (best effort, never throws).
    const live = useAppStore.getState().catalog.images.find(x => x.id === image.id) ?? image
    if (resolved.inProject) await recordExportedFile(resolved.inProject.root, resolved.inProject.path, live)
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
    cancelCurrent = null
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
  useAppStore.getState().status.completeOperation(batch.opId)
  unregisterOperationCancel(batch.opId)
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
 * Exports the given images sequentially with progress reporting (FR-EXP-003).
 * The destination is resolved once up-front — never per file.
 * @param images - The photos to export.
 * @param chosen - The export settings as chosen (a preset may ask for more than this device exports).
 * @param destination - Downloads, a folder, next to the originals, or the share queue.
 * @param resumeJobId - The interrupted batch being resumed (keeps its id, trace and finished files).
 * @param sequenceOf - `{Sequence}` numbers fixed by an earlier run, so a retry keeps each photo's file name.
 * @returns How many exported, which failed, and whether it was cancelled or paused.
 */
export async function exportImages(
  images: ImageRecord[],
  chosen: ExportSettings,
  destination: ExportDestination = DOWNLOADS,
  resumeJobId?: string,
  sequenceOf?: ReadonlyMap<string, number>
): Promise<ExportResult> {
  const status = useAppStore.getState().status
  const result: ExportResult = { exported: 0, failed: [], cancelled: false }
  if (images.length === 0) return result
  // What this device exports (PNG → JPEG 100, 16 → 8 bit on phones); the saved preset is left as it is.
  const settings = effectiveExportSettings(chosen, exportDeviceLimits()).settings
  await ensureFolderWritable(destination)

  cancelRequested = false
  const opId = `export-${Date.now()}`
  status.startOperation(opId, t("export.progress.photo", { current: 1, total: images.length }))
  registerOperationCancel(opId, cancelExport)
  status.markCancellable(opId)
  await storage.kv.set(LAST_SETTINGS_KEY, chosen)

  const jobId = resumeJobId ?? uuid()
  const share = destination.kind === "share"
  const batch: ExportBatch = {
    images,
    settings,
    destination,
    jobId,
    opId,
    share,
    startedAt: performance.now(),
    result,
    sequenceOf
  }
  markExportRunning(jobId, images.length)
  let checkpoint: ExportCheckpoint | null = {
    jobId,
    remaining: images.map(i => i.id),
    total: images.length,
    settings: chosen,
    destinationKind: destination.kind
  }
  writeExportCheckpoint(checkpoint)
  holdScreenAwake()
  if (share)
    beginExportQueue(images.length, t("export.progress.photo", { current: 1, total: images.length }), cancelExport)
  announce(t("export.announce.started", { count: images.length }))
  for (let i = 0; i < images.length; i++) {
    if (cancelRequested) {
      result.cancelled = true
      break
    }
    if (await exportOnePhoto(batch, i)) {
      result.paused = true
      break
    }
    if (!result.cancelled) {
      checkpoint = checkpoint && advanceCheckpoint(checkpoint, images[i].id)
      writeExportCheckpoint(checkpoint)
    }
    reportProgress(batch, i, 1)
  }

  finishBatch(batch)
  return result
}
