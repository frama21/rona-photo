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
} from "@/core/storage/helpers/filesystem-api.helper"
import { uuid } from "@/shared/helpers/uuid.helper"
import { notifyIfHidden } from "@/shared/helpers/notify.helper"
import { recordError } from "@/shared/services/error-log.service"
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
  getProjectDirHandle
} from "@/shared/services/catalog"
import type { PhotoExportJob, SourceFormat } from "@/core/export/types/export-job.types"
import { EXPORT_OUT_DIR } from "@/core/storage/constants/export-scratch.constant"
import { exportPhotoInWorker, disposeExportWorker } from "./export-worker-client.service"
import { ExportPhotoError } from "./export-photo-error.service"
import { readMainThreadHints } from "@/modules/export/helpers/export-hints.helper"
import { etaLabel } from "@/modules/export/helpers/export-eta.helper"
import { t } from "@/shared/i18n"
import { announce } from "@/shared/components/a11y"
import {
  addFailedExport,
  addReadyExport,
  beginExportQueue,
  finishExportQueue,
  updateExportQueue
} from "@/shared/components/export-queue"
import { holdScreenAwake, releaseScreenAwake } from "@/shared/services/wake-lock.service"
import { exportDeviceLimits } from "@/modules/export/helpers/export-hints.helper"
import { effectiveExportSettings } from "@/modules/export/helpers/export-limits.helper"
import { advanceCheckpoint, writeExportCheckpoint } from "./export-checkpoint.service"
import type { ExportCheckpoint } from "@/modules/export/types/export-checkpoint.types"
import { useAppStore } from "@/app/stores"
import { errorMessage } from "@/core/helpers/error-message.helper"
import type { ExportResult, ExportDestination } from "@/modules/export/types/export.types"
import {
  LAST_SETTINGS_KEY,
  LAST_EXPORT_DIR_KEY,
  WATERMARK_ASSET_KIND
} from "@/modules/export/constants/export.constant"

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
 * it), or OPFS for downloads. Also returns how to delete a partial file if the photo fails.
 * @param fileName - The file name.
 * @param image - The photo (for next-to-original writes).
 * @param destination - Downloads, a folder, or next to the originals.
 * @returns The worker target and a remover for failures.
 */
async function resolveTarget(
  fileName: string,
  image: ImageRecord,
  destination: ExportDestination
): Promise<{ target: PhotoExportJob["target"]; remove: () => Promise<void> }> {
  let root: FileSystemDirectoryHandle | null = null
  let path = fileName
  if (destination.kind === "folder" && destination.directory) root = destination.directory
  else if (destination.kind === "source") {
    const projectId = useAppStore.getState().catalog.projectId
    root = projectId ? getProjectDirHandle(projectId) : null
    if (!root) throw new ExportPhotoError("write")
    // Land next to the original, keeping its subfolder
    const parent = image.relativePath.split("/").slice(0, -1).join("/")
    path = parent ? `${parent}/${fileName}` : fileName
  }
  if (!root) return { target: { kind: "opfs", fileName }, remove: async () => undefined }
  const dirRoot = root
  const handle = await fileHandleInDirectory(dirRoot, path).catch(() => {
    throw new ExportPhotoError("write")
  })
  return {
    target: { kind: "handle", handle },
    remove: async () => {
      const parts = path.split("/")
      let dir = dirRoot
      for (const seg of parts.slice(0, -1)) dir = await dir.getDirectoryHandle(seg)
      await dir.removeEntry(parts[parts.length - 1]).catch(() => undefined)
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
  const base = image.fileName.replace(/\.[^.]+$/, "")
  const date = new Date().toISOString().slice(0, 10)
  const name =
    template
      .replaceAll("{OriginalName}", base)
      .replaceAll("{Sequence}", String(sequence).padStart(3, "0"))
      .replaceAll("{Date}", date)
      .trim() || base
  const ext = format === "jpeg" ? "jpg" : format === "tiff" ? "tif" : "png"
  return `${name}.${ext}`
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
  const projectId = useAppStore.getState().catalog.projectId!
  const preview = original
    ? null
    : // Original unreachable: fall back to the cached 1920px preview — for RAW that is the demosaiced one the
      // Develop view showed, so the export still matches what the user saw (just at preview resolution).
      ((await storage.readAsset(
        projectId,
        "previews",
        image.isRaw ? `${image.id}-demosaic.jpg` : `${image.id}.jpg`,
        "preview"
      )) ?? (await storage.readAsset(projectId, "previews", `${image.id}.jpg`, "preview")))
  const source = original ?? preview
  if (!source) throw new ExportPhotoError("decode")
  let sourceFormat: SourceFormat = "image"
  if (original && image.enhanced) sourceFormat = "enhanced-dng"
  else if (original && image.isRaw) sourceFormat = "raw"

  const aiMaskBitmaps: Array<{ id: string; bitmap: ImageBitmap }> = []
  for (const mask of image.masks) {
    if (mask.kind.startsWith("ai-") && "bitmapRef" in mask && mask.bitmapRef) {
      const bmp = await loadMaskBitmap(mask.bitmapRef)
      if (bmp) aiMaskBitmaps.push({ id: mask.id, bitmap: bmp })
    }
  }
  const wm = settings.watermark
  const watermarkBlob =
    wm.enabled && (wm.kind ?? "text") === "image" && wm.imageRef ? await loadWatermarkImage(wm.imageRef) : null
  const exifSource: ExifWriteSource | null =
    settings.metadata === "none"
      ? null
      : {
          exif: image.exif,
          metadata: image.metadata,
          mode: settings.metadata === "copyright" ? "copyright" : "all",
          includeLocation: settings.includeLocation
        }
  const job: PhotoExportJob = {
    jobId,
    imageId: image.id,
    source,
    sourceName: original ? image.fileName : `${image.id}.jpg`,
    sourceFormat,
    sourceWidth: image.dimensions.width,
    sourceHeight: image.dimensions.height,
    editSettings: image.editSettings,
    masks: image.masks,
    aiMaskBitmaps,
    lut: await getLutForSettings(image.editSettings),
    watermarkBlob,
    settings,
    grainSeed: grainSeedFor(image),
    originalForExif: canCopyOriginalExif(settings, image.mimeType) && original ? original : null,
    exifSource,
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
 * Exports the given images sequentially with progress reporting (FR-EXP-003).
 * The destination is resolved once up-front — never per file.
 * @param images - The photos to export.
 * @param chosen - The export settings as chosen (a preset may ask for more than this device exports).
 * @param destination - Downloads, a folder, next to the originals, or the share queue.
 * @param resumeJobId - The interrupted batch being resumed (keeps its id, trace and finished files).
 * @returns How many exported, which failed, and whether it was cancelled or paused.
 */
export async function exportImages(
  images: ImageRecord[],
  chosen: ExportSettings,
  destination: ExportDestination = { kind: "downloads" },
  resumeJobId?: string
): Promise<ExportResult> {
  const status = useAppStore.getState().status
  const result: ExportResult = { exported: 0, failed: [], cancelled: false }
  if (images.length === 0) return result
  // What this device exports (PNG → JPEG 100, 16 → 8 bit on phones); the saved preset is left as it is.
  const settings = effectiveExportSettings(chosen, exportDeviceLimits()).settings

  // Ask for folder permission once, before rendering anything: a mid-batch
  // permission prompt (or a denial after 20 renders) is wasted work.
  if (destination.kind === "folder") {
    if (!destination.directory) throw new Error("Choose a destination folder first")
    const granted = await ensureHandlePermission(destination.directory, "readwrite")
    if (!granted) throw new Error("Permission to write to that folder was denied")
  }

  cancelRequested = false
  const opId = `export-${Date.now()}`
  status.startOperation(opId, t("export.progress.photo", { current: 1, total: images.length }))
  registerOperationCancel(opId, cancelExport)
  status.markCancellable(opId)
  await storage.kv.set(LAST_SETTINGS_KEY, chosen)

  const startedAt = performance.now()
  const jobId = resumeJobId ?? uuid()
  const share = destination.kind === "share"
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
    const image = images[i]
    const fileName = buildFileName(settings.namingTemplate, image, i + 1, settings.format)
    const trace = startExportTrace({
      jobId,
      index: i + 1,
      megapixels: (image.dimensions.width * image.dimensions.height) / 1e6,
      format: `${settings.format}${settings.bitDepth === 16 ? "16" : ""}`
    })
    /**
     * Status bar: photo k of N plus this photo's band progress, with an ETA from the measured throughput.
     * @param fraction - How much of this photo is done (0–1).
     */
    const report = (fraction: number): void => {
      const done = i + fraction
      const pct = Math.round((done / images.length) * 100)
      const label = etaLabel(i + 1, images.length, done, performance.now() - startedAt)
      useAppStore.getState().status.updateOperation(opId, pct, label)
      if (share) updateExportQueue(i + 1, pct, label)
    }
    /**
     * Deletes this photo's partial file in the destination folder (set once the target exists).
     * @returns When done.
     */
    let remove: () => Promise<void> = async () => undefined
    try {
      const resolved = await resolveTarget(fileName, image, destination)
      remove = resolved.remove
      const { job, transfer } = await buildPhotoJob(image, settings, jobId, resolved.target)
      const run = exportPhotoInWorker(job, transfer, {
        onProgress: p => report(p.band / p.bands),
        onPhase: e => recordExportPhase(trace, e)
      })
      cancelCurrent = run.cancel
      const out = await run.done
      const deliverStart = performance.now()
      if (share) addReadyExport(jobId, out.file as File)
      else if (resolved.target.kind === "opfs") {
        downloadBlob(out.file, fileName)
        // The browser reads the download from the OPFS-backed file; delete it once that has surely started.
        setTimeout(() => void removeOpfsOutput(jobId, fileName), 60_000)
      }
      recordExportPhase(trace, { phase: "deliver", at: 0, durationMs: performance.now() - deliverStart })
      if (out.fromEmbeddedPreview) result.embeddedPreview = (result.embeddedPreview ?? 0) + 1
      finishExportTrace(trace, "ok")
      result.exported++
      announce(t("export.announce.photo-done", { current: i + 1, total: images.length }))
    } catch (err) {
      const code = err instanceof ExportPhotoError ? err.code : "write"
      await remove()
      finishExportTrace(trace, code === "cancelled" ? "cancelled" : "failed")
      if (code === "cancelled") result.cancelled = true
      else {
        const reason = t(`export.failure.${code}`)
        result.failed.push({ fileName: image.fileName, reason, code })
        if (share) addFailedExport(image.fileName, reason)
        announce(t("export.announce.photo-failed", { name: image.fileName, reason }), "assertive")
        // The folder's permission lapsed mid-batch: stop here; the checkpoint lets the user resume after allowing it.
        if (
          code === "write" &&
          destination.directory &&
          !(await ensureHandlePermission(destination.directory, "readwrite", false))
        ) {
          result.paused = true
          break
        }
      }
      if (code !== "cancelled" && !(err instanceof ExportPhotoError)) recordError(errorMessage(err))
    } finally {
      cancelCurrent = null
    }
    if (!result.cancelled) {
      checkpoint = checkpoint && advanceCheckpoint(checkpoint, image.id)
      writeExportCheckpoint(checkpoint)
    }
    report(1)
  }

  useAppStore.getState().status.completeOperation(opId)
  unregisterOperationCancel(opId)
  disposeExportWorker()
  clearExportRunning()
  releaseScreenAwake()
  if (share) finishExportQueue()
  // A cancelled batch is over; a paused one keeps its checkpoint for "Resume".
  if (!result.paused) writeExportCheckpoint(null)

  // Opt-in system notification for a batch that finished while the tab was hidden.
  if (useAppStore.getState().ui.notifyOnExport && result.exported > 0) {
    notifyIfHidden(
      t("export.notify.title"),
      t("export.notify.body", { count: result.exported, failed: result.failed.length })
    )
  }
  return result
}
