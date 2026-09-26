/**
 * Export pipeline (PRD L5): full-resolution render through the same WebGL
 * pipeline as the preview, resize, watermark, encode (JPEG/PNG/TIFF),
 * template naming, queued batch processing with progress.
 */

import { storage } from "@/core/storage/services/storage.service"
import {
  downloadBlob,
  ensureHandlePermission,
  pickDirectory,
  supportsFileSystemAccess,
  writeFileInDirectory
} from "@/core/storage/helpers/filesystem-api.helper"
import { uuid } from "@/shared/helpers/uuid.helper"
import { notifyIfHidden } from "@/shared/helpers/notify.helper"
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
import type { LinearImage } from "@/core/color/types/raw-color.types"
import {
  loadMaskBitmap,
  getLutForSettings,
  grainSeedFor,
  getOriginalBlob,
  getProjectDirHandle
} from "@/shared/services/catalog"
import type { ComposeExportInput } from "@/core/export/services/export-render.service"
import { renderExportJob, disposeExportWorker } from "./export-worker-client.service"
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
 * Writes one finished file to the batch destination.
 * @param blob - The exported file.
 * @param fileName - Its name.
 * @param image - The photo (for next-to-original writes).
 * @param destination - Downloads, a folder, or next to the originals.
 */
async function writeExport(
  blob: Blob,
  fileName: string,
  image: ImageRecord,
  destination: ExportDestination
): Promise<void> {
  if (destination.kind === "folder" && destination.directory) {
    const ok = await writeFileInDirectory(destination.directory, fileName, blob)
    if (!ok) throw new Error("Could not write to the chosen folder")
    return
  }

  if (destination.kind === "source") {
    const projectId = useAppStore.getState().catalog.projectId
    const root = projectId ? getProjectDirHandle(projectId) : null
    if (!root) throw new Error("This project is not bound to a folder")
    // Land next to the original, keeping its subfolder
    const parent = image.relativePath.split("/").slice(0, -1).join("/")
    const path = parent ? `${parent}/${fileName}` : fileName
    const ok = await writeFileInDirectory(root, path, blob)
    if (!ok) throw new Error("Could not write next to the original")
    return
  }

  downloadBlob(blob, fileName)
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
 * Resolves everything one photo's render needs — all the store/storage/FS/decode
 * I/O — on the main thread, and marshals it for `composeExport` (which may run in
 * a worker). Returns the transfer list: the source bitmap and any AI-mask
 * bitmaps are handed over (freshly created per photo); the LUT, watermark and
 * EXIF blobs are cloned by postMessage, never transferred.
 * @param image - The photo.
 * @param settings - The export settings.
 * @returns The render input and the objects to transfer.
 */
async function resolveExportInputs(
  image: ImageRecord,
  settings: ExportSettings
): Promise<{ input: ComposeExportInput; transfer: Transferable[] }> {
  const original = await getOriginalBlob(image)
  const projectId = useAppStore.getState().catalog.projectId!
  const sourceBlob =
    original ??
    // Original unreachable: fall back to the cached 1920px preview — for RAW
    // that is the demosaiced one the Develop view showed, so the export still
    // matches what the user saw (just at preview resolution).
    (await storage.readAsset(
      projectId,
      "previews",
      image.isRaw ? `${image.id}-demosaic.jpg` : `${image.id}.jpg`,
      "preview"
    )) ??
    (await storage.readAsset(projectId, "previews", `${image.id}.jpg`, "preview"))
  if (!sourceBlob) throw new Error("Original file not found")

  let source: ImageBitmap
  let linear: LinearImage | undefined
  try {
    if (image.enhanced) {
      // A best-effort enhanced .DNG is a plain 16-bit RGB TIFF — decode it via
      // the TIFF path (never libraw, which rejects it), preferring the DNG's own
      // resolution and falling back to the baked demosaic preview.
      const { decodeEnhancedDng } = await import("@/core/codecs/decode/services/decode-image.service")
      source = original ? await decodeEnhancedDng(original) : await createImageBitmap(sourceBlob)
    } else if (image.isRaw && original) {
      // Full-resolution demosaic through libraw-wasm's own worker (Phase 3).
      const { decodeImageFile } = await import("@/core/codecs/decode/services/decode-image.service")
      const decoded = await decodeImageFile(new File([original], image.fileName, { type: image.mimeType }), "full")
      source = decoded.bitmap
      // PV2: export renders the same linear image Develop does, at full resolution (ADR-0022).
      linear = decoded.linear
    } else {
      source = await createImageBitmap(sourceBlob)
    }
  } catch {
    throw new Error("Cannot decode source for export")
  }

  const lut = await getLutForSettings(image.editSettings)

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

  const originalForExif = canCopyOriginalExif(settings, image.mimeType) && original ? original : null
  const exifSource: ExifWriteSource | null =
    settings.metadata === "none"
      ? null
      : {
          exif: image.exif,
          metadata: image.metadata,
          mode: settings.metadata === "copyright" ? "copyright" : "all",
          includeLocation: settings.includeLocation
        }

  const input: ComposeExportInput = {
    source,
    linear,
    editSettings: image.editSettings,
    masks: image.masks,
    aiMaskBitmaps,
    lut,
    watermarkBlob,
    settings,
    grainSeed: grainSeedFor(image),
    originalForExif,
    exifSource,
    gpuBackend: useAppStore.getState().ui.gpuBackend
  }
  const transfer: Transferable[] = [source, ...aiMaskBitmaps.map(m => m.bitmap)]
  if (linear) transfer.push(linear.data.buffer)
  return { input, transfer }
}

let cancelRequested = false

/** Asks the running export to stop after the current photo. */
function cancelExport(): void {
  cancelRequested = true
}

/**
 * A short duration, e.g. "40s" or "2m 5s".
 * @param ms - The duration in ms.
 * @returns The formatted duration.
 */
function formatDuration(ms: number): string {
  const totalSeconds = Math.max(1, Math.round(ms / 1000))
  if (totalSeconds < 60) return `${totalSeconds}s`
  const minutes = Math.floor(totalSeconds / 60)
  const seconds = totalSeconds % 60
  if (minutes < 60) return seconds === 0 ? `${minutes}m` : `${minutes}m ${seconds}s`
  const hours = Math.floor(minutes / 60)
  return `${hours}h ${minutes % 60}m`
}

/**
 * "Exporting 3 of 12 — about 40s left" (UID §14.3, PRD FR-EXP-003 ETA).
 * The estimate is a running mean over the photos finished so far, which is
 * steadier than a per-image estimate when sizes vary. The first photo has no
 * history to average, so it reports no ETA rather than a wild one.
 * @param done - Photos finished.
 * @param total - Photos in the batch.
 * @param elapsedMs - Time spent so far.
 * @returns The status label.
 */
function exportProgressLabel(done: number, total: number, elapsedMs: number): string {
  const base = `Exporting ${Math.min(done + 1, total)} of ${total}`
  if (done === 0 || done >= total) return `${base}…`
  const remaining = (elapsedMs / done) * (total - done)
  return `${base} — about ${formatDuration(remaining)} left`
}

/**
 * Exports the given images sequentially with progress reporting (FR-EXP-003).
 * The destination is resolved once up-front — never per file.
 * @param images - The photos to export.
 * @param settings - The export settings.
 * @param destination - Downloads, a folder, or next to the originals.
 * @returns How many exported, which failed, and whether it was cancelled.
 */
export async function exportImages(
  images: ImageRecord[],
  settings: ExportSettings,
  destination: ExportDestination = { kind: "downloads" }
): Promise<ExportResult> {
  const status = useAppStore.getState().status
  const result: ExportResult = { exported: 0, failed: [], cancelled: false }
  if (images.length === 0) return result

  // Ask for folder permission once, before rendering anything: a mid-batch
  // permission prompt (or a denial after 20 renders) is wasted work.
  if (destination.kind === "folder") {
    if (!destination.directory) throw new Error("Choose a destination folder first")
    const granted = await ensureHandlePermission(destination.directory, "readwrite")
    if (!granted) throw new Error("Permission to write to that folder was denied")
  }

  cancelRequested = false
  const opId = `export-${Date.now()}`
  status.startOperation(opId, `Exporting ${images.length} photo${images.length > 1 ? "s" : ""}…`)
  registerOperationCancel(opId, cancelExport)
  status.markCancellable(opId)
  await storage.kv.set(LAST_SETTINGS_KEY, settings)

  const startedAt = performance.now()
  const jobId = uuid()
  markExportRunning(jobId, images.length)
  for (let i = 0; i < images.length; i++) {
    if (cancelRequested) {
      result.cancelled = true
      break
    }
    const image = images[i]
    const trace = startExportTrace({
      jobId,
      index: i + 1,
      megapixels: (image.dimensions.width * image.dimensions.height) / 1e6,
      format: `${settings.format}${settings.bitDepth === 16 ? "16" : ""}`
    })
    const photoStart = performance.now()
    let phase: "decode" | "encode" | "write" = "decode"
    let phaseStart = photoStart
    /**
     * Records the phase that just ended and starts the next one.
     * @param next - The phase that starts now.
     * @param error - Error code when the phase failed.
     */
    const endPhase = (next: typeof phase, error?: string): void => {
      const now = performance.now()
      recordExportPhase(trace, { phase, at: phaseStart - photoStart, durationMs: now - phaseStart, error })
      phase = next
      phaseStart = now
    }
    try {
      const { input, transfer } = await resolveExportInputs(image, settings)
      endPhase("encode")
      const blob = await renderExportJob(input, transfer)
      endPhase("write")
      const fileName = buildFileName(settings.namingTemplate, image, i + 1, settings.format)
      await writeExport(blob, fileName, image, destination)
      endPhase("write")
      finishExportTrace(trace, "ok")
      result.exported++
    } catch (err) {
      endPhase(phase, err instanceof Error ? err.name : "error")
      finishExportTrace(trace, "failed")
      result.failed.push({ fileName: image.fileName, reason: errorMessage(err) })
    }
    const done = i + 1
    useAppStore
      .getState()
      .status.updateOperation(
        opId,
        Math.round((done / images.length) * 100),
        exportProgressLabel(done, images.length, performance.now() - startedAt)
      )
  }

  useAppStore.getState().status.completeOperation(opId)
  unregisterOperationCancel(opId)
  disposeExportWorker()
  clearExportRunning()

  // Opt-in system notification for a batch that finished while the tab was hidden.
  if (useAppStore.getState().ui.notifyOnExport && result.exported > 0) {
    const n = result.exported
    const failed = result.failed.length ? `, ${result.failed.length} failed` : ""
    notifyIfHidden("Export complete", `${n} photo${n === 1 ? "" : "s"} exported${failed}.`)
  }
  return result
}
