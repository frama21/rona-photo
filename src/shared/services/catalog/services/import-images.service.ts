/**
 * Import pipeline (PRD FR-CAT-002): decode → EXIF → thumbnails/previews →
 * pHash → catalog records. Runs sequentially with progress reporting so the
 * UI thread stays responsive between files.
 */

import { storage } from "@/core/storage/services"
import { isRawName } from "@/core/storage/helpers"
import type { ScannedFile } from "@/core/storage/types"
import {
  DEFAULT_PREVIEW_RESOLUTION,
  MAX_CATALOG_SIZE,
  MAX_JSON_DEPTH,
  MAX_PRESET_JSON_BYTES,
  MAX_XMP_BYTES
} from "@/app/config"
import { uuid } from "@/shared/helpers"
import { assertSize, isWithinJsonDepth, InputLimitError } from "@/shared/services/input-limits.service"
import { createDefaultEditSettings, hydrateEditSettings } from "@/shared/entities/edit-settings"
import {
  isColorLabel,
  isNearDuplicate,
  isPv2Raw,
  RAW_PROCESS_VERSION,
  type ColorLabel,
  type Flag,
  type ImageRecord,
  type Rating
} from "@/shared/entities/image-record"
import { hydrateMasks } from "@/shared/entities/masks"
import { decodeImageFile, isRawFile, UnsupportedFormatError } from "@/core/codecs/decode/services"
import { computePHash, generateThumbnails } from "@/core/codecs/decode/helpers"
import { extractExif } from "@/core/codecs/exif/helpers"
import { useAppStore } from "@/app/stores"
import { refreshRecentCount } from "./project.service"
import { errorMessage, markImport, serialQueue, timedStage } from "@/core/helpers"
import type { ImportOptions, ImportSummary, Processed } from "@/shared/services/catalog/types"
import { registerOperationCancel, unregisterOperationCancel } from "@/shared/services/operation-cancel.service"
import { importProfile, importProgressLabel, sizesFor } from "@/shared/services/catalog/helpers"
import { t } from "@/shared/i18n"
import { toast } from "@/shared/components/ui"
import { warmLinearCaches } from "@/shared/services/processing/services/warmup.service"
import { FLAGS, FLUSH_MAX, LEFT, NEAR_DUPLICATE_MAX_BITS } from "@/shared/services/catalog/constants"

/**
 * A 0-5 star rating from an untrusted sidecar value.
 * @param value - The stored rating.
 * @returns The rating.
 */
function clampRating(value: unknown): Rating {
  const n = typeof value === "number" ? Math.min(5, Math.max(0, Math.round(value))) : 0
  return n as Rating
}

/**
 * XMP Label ("Blue"/localized) → RONA ColorLabel, else "none".
 * @param label - The XMP label text.
 * @returns The colour label.
 */
function toColorLabel(label: string | undefined): ColorLabel {
  const l = label?.trim().toLowerCase() ?? ""
  return (isColorLabel(l) ? l : "none") as ColorLabel
}

/**
 * Marks a record as edited now.
 * @param record - The photo record (mutated).
 */
function markEdited(record: ImageRecord): void {
  record.processed = true
  record.editedAt = new Date().toISOString()
}

/**
 * Applies a parsed RONA sidecar's fields to a record.
 * @param record - The new photo record (mutated).
 * @param data - The parsed `.rona.json` (app === "RONA").
 */
function applyRonaData(record: ImageRecord, data: Record<string, unknown>): void {
  record.rating = clampRating(data.rating)
  if (isColorLabel(data.colorLabel)) {
    record.colorLabel = data.colorLabel as ColorLabel
  }
  if (typeof data.flag === "string" && FLAGS.has(data.flag)) record.flag = data.flag as Flag
  if (Array.isArray(data.keywords)) record.keywords = data.keywords.filter(k => typeof k === "string")
  if (data.metadata && typeof data.metadata === "object" && !Array.isArray(data.metadata)) {
    record.metadata = data.metadata as ImageRecord["metadata"]
  }
  // Masks feed the renderer's uniforms — coerce each entry onto per-kind
  // defaults so a crafted sidecar can't inject NaN geometry or a bad shape.
  if (Array.isArray(data.masks)) record.masks = hydrateMasks(data.masks, uuid)
  if (data.editSettings) record.editSettings = hydrateEditSettings(data.editSettings)
  markEdited(record)
}

/**
 * Applies a `.rona.json` sidecar.
 * @param record - The new photo record (mutated).
 * @param file - The sidecar.
 * @returns True when it was a readable RONA sidecar (the XMP fallback is then skipped).
 */
async function applyRonaSidecar(record: ImageRecord, file: File): Promise<boolean> {
  try {
    assertSize(file.size, MAX_PRESET_JSON_BYTES, ".rona.json sidecar")
    const data = JSON.parse(await file.text()) as Record<string, unknown>
    if (!isWithinJsonDepth(data, MAX_JSON_DEPTH))
      throw new InputLimitError(".rona.json sidecar is too deeply nested")
    if (data?.app !== "RONA") return false
    applyRonaData(record, data)
    return true
  } catch {
    // corrupt/foreign RONA sidecar — fall through to the XMP fallback
    return false
  }
}

/**
 * Applies a camera-raw `.xmp` sidecar; best-effort, an unreadable one is ignored.
 * @param record - The new photo record (mutated).
 * @param file - The sidecar.
 */
async function applyXmpSidecar(record: ImageRecord, file: File): Promise<void> {
  try {
    assertSize(file.size, MAX_XMP_BYTES, ".xmp sidecar")
    const { parseXmpString, pv2WhiteBalanceFromCrs, cameraProfileFromCrs } = await import("@/shared/entities/xmp")
    const { settings, rating, label, unmapped } = parseXmpString(await file.text())
    // A packet with nothing RONA can read (a stray or empty .xmp) must not mark the photo edited
    if (Object.keys(settings).length === 0 && rating === undefined && !label && !unmapped) return
    // PV2 RAW: the XMP absolute Kelvin/tint (or "As Shot") → shifts from this file's as-shot white.
    if (isPv2Raw(record) && record.asShot)
      Object.assign(settings, pv2WhiteBalanceFromCrs(settings, unmapped?.["WhiteBalance"], record.asShot))
    const profile = isPv2Raw(record) ? cameraProfileFromCrs(unmapped?.["CameraProfile"]) : undefined
    if (profile) settings.cameraProfile = { id: profile, amount: 100 }
    record.editSettings = hydrateEditSettings(settings)
    if (rating !== undefined) record.rating = clampRating(rating)
    const color = toColorLabel(label)
    if (color !== "none") record.colorLabel = color
    if (unmapped) record.xmpExtra = unmapped
    markEdited(record)
    // One history entry (SRS-FTR-004): the develop panel shows where these settings came from, and Undo returns to the
    // untouched photo.
    record.history = [
      {
        id: uuid(),
        label: "Imported from XMP", // i18n-ignore: history names are stored project data, English by design
        at: new Date().toISOString(),
        settings: structuredClone(record.editSettings),
        masks: []
      }
    ]
    record.historyIndex = 0
  } catch {
    // best-effort: ignore an unreadable/malformed sidecar
  }
}

/**
 * Hydrates a freshly-built record from a sibling develop sidecar found at import
 * (FR-CAT-002 / §4.5). A RONA `.rona.json` wins over a camera-raw `.xmp`; both
 * are best-effort — a malformed sidecar never fails the photo's import.
 * @param record - The new photo record (mutated).
 * @param sidecar - The `.rona.json` and/or `.xmp` found next to the photo.
 */
export async function applySidecar(record: ImageRecord, sidecar: { rona?: File; xmp?: File }): Promise<void> {
  // The RONA parse is guarded on its own so a corrupt `.rona.json` still lets
  // a valid sibling `.xmp` be applied (that fallback exists for exactly this).
  if (sidecar.rona && (await applyRonaSidecar(record, sidecar.rona))) return
  if (sidecar.xmp) await applyXmpSidecar(record, sidecar.xmp)
}

/**
 * Imports one file: decodes it, extracts EXIF, writes thumbnails and the preview (and the original when copying), and builds its record.
 * @param projectId - The open project.
 * @param scanned - The file and its relative path and sidecars.
 * @param copyOriginal - Store a copy of the original (browser-storage projects).
 * @param previewResolution - Long edge of the preview in pixels.
 * @returns The new record (throws for a file that cannot be decoded).
 */
async function processFile(
  projectId: string,
  scanned: ScannedFile,
  copyOriginal: boolean,
  previewResolution: number
): Promise<ImageRecord> {
  const { file, relativePath } = scanned
  const id = uuid()
  const exif = await timedStage(file.name, "exif", () => extractExif(file))
  const raw = isRawFile(file.name)

  const record: ImageRecord = {
    id,
    fileName: file.name,
    relativePath,
    fileSize: file.size,
    mimeType: file.type || "application/octet-stream",
    dimensions: { width: 0, height: 0 },
    captureDate: exif.dateTime ?? new Date(file.lastModified).toISOString(),
    importDate: new Date().toISOString(),
    exif,
    rating: 0,
    colorLabel: "none",
    flag: "none",
    keywords: [],
    metadata: {},
    editSettings: createDefaultEditSettings(),
    masks: [],
    snapshots: [],
    history: [],
    historyIndex: -1,
    phash: "",
    isRaw: raw,
    ...(raw ? { processVersion: RAW_PROCESS_VERSION } : {}),
    unsupported: false,
    missing: false,
    processed: false
  }

  try {
    const decoded = await timedStage(file.name, "decode", () => decodeImageFile(file, "import", previewResolution))
    const { bitmap } = decoded
    void timedStage(file.name, `bitmap:${decoded.width}x${decoded.height}`, () => 0)
    // RAW previews may be smaller than the sensor output — record full dims
    record.dimensions = {
      width: decoded.fullWidth ?? decoded.width,
      height: decoded.fullHeight ?? decoded.height
    }
    // LibRaw metadata is more reliable than exifreader for RAW files
    if (decoded.exif) {
      record.exif = { ...record.exif, ...decoded.exif }
      if (decoded.exif.dateTime) record.captureDate = decoded.exif.dateTime
    }
    if (decoded.rawColor)
      record.asShot = { kelvin: decoded.rawColor.asShotKelvin, tint: decoded.rawColor.asShotTint }
    record.phash = await timedStage(file.name, "phash", () => computePHash(bitmap))

    const thumbs = await timedStage(file.name, "thumbs-encode", () =>
      generateThumbnails(bitmap, sizesFor(previewResolution))
    )
    await timedStage(file.name, "thumbs-write", async () => {
      for (const thumb of thumbs) {
        const kind = thumb.name === "preview" ? "previews" : "thumbnails"
        await storage.writeAsset(
          projectId,
          kind,
          `${id}.jpg`,
          thumb.blob,
          thumb.name as "sm" | "md" | "lg" | "preview"
        )
      }
    })
    bitmap.close()
  } catch (err) {
    if (err instanceof UnsupportedFormatError) {
      record.unsupported = true
      record.decodeError = err.message
      record.decodeErrorKind = err.reason
    } else {
      throw err
    }
  }

  // Hydrate develop state from a sibling sidecar (edits/rating/label survive a
  // another editor or a prior RONA session). Applied after decode so it wins over
  // defaults but does not disturb dimensions/exif/phash.
  if (scanned.sidecar) await timedStage(file.name, "sidecar", () => applySidecar(record, scanned.sidecar!))

  // OPFS-mode projects keep a copy of the original so editing survives reloads
  if (copyOriginal && !record.unsupported) {
    await timedStage(file.name, "original-copy", () =>
      storage.writeAsset(projectId, "originals", relativePath, file)
    )
  }

  return record
}

/**
 * Drops a duplicate (by pHash, when asked) or queues the record for the catalog, counting it in the summary.
 * @param projectId - The open project.
 * @param record - The imported record.
 * @param run - The running summary, pending batch and known hashes (all mutated).
 */
async function keepOrSkip(
  projectId: string,
  record: ImageRecord,
  run: { summary: ImportSummary; batch: ImageRecord[]; existingHashes: Set<string>; skipDuplicates?: boolean }
): Promise<void> {
  const { summary } = run
  if (run.skipDuplicates && isNearDuplicate(record.phash, run.existingHashes, NEAR_DUPLICATE_MAX_BITS)) {
    summary.skippedDuplicates++
    await storage.deleteAssetsFor(projectId, record.id)
    return
  }
  run.batch.push(record)
  if (record.phash) run.existingHashes.add(record.phash)
  if (!record.unsupported) {
    summary.imported++
    summary.importedIds.push(record.id)
    return
  }
  summary.unsupported++
  if (record.isRaw) summary.rawCataloged++
}

/** One import at a time: the next one counts the limit and the duplicates from what the previous one left. */
const inTurn = serialQueue()
/** The imports that run or wait, by operation. */
const imports = new Map<string, { projectId: string; controller: AbortController }>()
let nextImport = 0

/**
 * Whether files are being imported into the open project (or wait to be).
 * @returns True while they are.
 */
export function isImporting(): boolean {
  const { projectId } = useAppStore.getState().catalog
  return [...imports.values()].some(i => i.projectId === projectId)
}

/** Stops every import because its project is being left. Photos already in the Library stay. */
export function stopImport(): void {
  for (const { controller } of imports.values()) controller.abort(LEFT)
}

/**
 * Deletes the files written for photos that did not make it into the catalog.
 * @param projectId - The project they were written for.
 * @param records - The photos.
 */
async function discard(projectId: string, records: ImageRecord[]): Promise<void> {
  for (const record of records) await storage.deleteAssetsFor(projectId, record.id)
}

/**
 * Imports files into the open project, after the imports asked for before it. Photos are processed a few at a time (see {@link importProfile}) but are
 * checked for duplicates and added to the catalog strictly in order, in growing batches (1, 2, 4, 8) so the first
 * photos appear right away and the grid is not re-rendered per file. Cancelling (the status bar's ✕ or `options.signal`)
 * keeps what was already added and discards the photo in flight.
 * @param files - The files to import.
 * @param options - Duplicate handling and cancellation.
 * @returns Counts of imported, duplicate, unsupported and RAW files, the errors and whether it was cancelled.
 */
export async function importFiles(files: ScannedFile[], options: ImportOptions = {}): Promise<ImportSummary> {
  const { catalog, status } = useAppStore.getState()
  const projectId = options.projectId ?? catalog.projectId
  if (!projectId) throw new Error("No project open")
  const opId = `import-${Date.now()}-${nextImport++}`
  const controller = new AbortController()
  /**
   * Stops the import (the status bar's ✕ or the caller's signal).
   * @returns Nothing.
   */
  const abort = () => controller.abort()
  if (options.signal?.aborted) abort()
  options.signal?.addEventListener("abort", abort)
  if (imports.size > 0) {
    status.startOperation(opId, t("import.import-dialog.import-waiting", { count: files.length }))
    status.markCancellable(opId)
  }
  imports.set(opId, { projectId, controller })
  registerOperationCancel(opId, abort)
  let handedOver = false
  try {
    const run = await inTurn(() => importNow(files, options, { opId, projectId, signal: controller.signal }))
    handedOver = run.handedOver
    return run.summary
  } finally {
    imports.delete(opId)
    options.signal?.removeEventListener("abort", abort)
    if (!handedOver) {
      unregisterOperationCancel(opId)
      useAppStore.getState().status.completeOperation(opId)
    }
  }
}

/**
 * Runs one import when its turn comes (see `importFiles`).
 * @param files - The files to import.
 * @param options - Duplicate handling.
 * @param job - The operation, the project the photos are for, and what stops it.
 * @returns The summary, and whether the operation goes on as the background preparation of edited RAWs.
 */
async function importNow(
  files: ScannedFile[],
  options: ImportOptions,
  job: { opId: string; projectId: string; signal: AbortSignal }
): Promise<{ summary: ImportSummary; handedOver: boolean }> {
  const { opId, projectId, signal } = job
  const state = useAppStore.getState()

  const summary: ImportSummary = {
    imported: 0,
    skippedDuplicates: 0,
    unsupported: 0,
    rawCataloged: 0,
    errors: [],
    importedIds: [],
    cancelled: false
  }

  if (signal.reason === LEFT || state.catalog.projectId !== projectId)
    return { summary: { ...summary, cancelled: true }, handedOver: false }

  const existingCount = state.catalog.images.length
  const capacity = MAX_CATALOG_SIZE - existingCount
  const queue = files.slice(0, Math.max(capacity, 0))
  // Never cut silently: one info toast says how many were left out.
  if (queue.length < files.length)
    toast({
      type: "info",
      title: t("catalog.limit-toast", { count: files.length - queue.length, limit: MAX_CATALOG_SIZE })
    })
  if (queue.length === 0) return { summary, handedOver: false }

  markImport("start")
  const startedAt = performance.now()
  const total = queue.length
  state.status.startOperation(opId, importProgressLabel(0, total, 0))
  state.status.markCancellable(opId)
  const { concurrency } = importProfile()
  // The stages the user will see: the import itself and, for RAWs whose sidecar carries edits, the background
  // preparation that renders those edits into their thumbnails. Other RAWs are decoded when opened (ADR-0033).
  const willPrepare = queue.some(f => isRawName(f.relativePath) && f.sidecar)
  state.status.patchOperation(opId, {
    detail: t("import.import-dialog.import-detail"),
    steps: willPrepare
      ? [t("import.import-dialog.step-import"), t("import.import-dialog.step-prepare")]
      : [t("import.import-dialog.step-import")],
    stepIndex: 0
  })

  // Dev-only switch for perf runs: skip the OPFS copy of the originals (a browser-storage project's only extra stage,
  // absent in folder projects), so a large set does not run into the profile's storage quota.
  const skipCopy =
    import.meta.env.DEV && (globalThis as { __ronaSkipOriginalCopy?: boolean }).__ronaSkipOriginalCopy
  const copyOriginal = state.catalog.projectMode === "opfs" && !skipCopy
  const previewResolution = state.catalog.projectSettings.previewResolution || DEFAULT_PREVIEW_RESOLUTION
  const existingHashes = new Set(state.catalog.images.map(img => img.phash).filter(h => h.length > 0))
  const batch: ImageRecord[] = []
  let flushSize = 1
  /** The project is gone from the screen: whatever is not in the catalog yet is dropped, files included. */
  let left = false
  /** Adds the pending records to the catalog in one store update. */
  const flush = () => {
    if (batch.length === 0) return
    markImport("flush")
    left ||= signal.reason === LEFT || !useAppStore.getState().catalog.addImages([...batch], projectId)
    if (left) return
    batch.length = 0
    flushSize = Math.min(FLUSH_MAX, flushSize * 2)
  }
  const leaving = new Promise<null>(resolve =>
    signal.addEventListener("abort", () => signal.reason === LEFT && resolve(null))
  )

  const pending: Array<Promise<Processed>> = []
  /**
   * Starts the next file; a promise's index equals its file's index, so results are consumed in order.
   */
  const startNext = () => {
    const scanned = queue[pending.length]
    pending.push(
      processFile(projectId, scanned, copyOriginal, previewResolution).then(
        record => ({ record }),
        error => ({ error })
      )
    )
  }

  let consumed = 0
  for (let i = 0; i < Math.min(concurrency, total); i++) startNext()
  while (consumed < total && !signal.aborted && !left) {
    const result = await Promise.race([pending[consumed], leaving])
    if (!result) break
    if (pending.length < total) startNext()
    const scanned = queue[consumed]
    consumed++
    if ("record" in result) {
      await keepOrSkip(projectId, result.record, {
        summary,
        batch,
        existingHashes,
        skipDuplicates: options.skipDuplicates
      })
    } else {
      summary.errors.push({ file: scanned.file.name, message: errorMessage(result.error) })
    }
    useAppStore
      .getState()
      .status.updateOperation(
        opId,
        Math.round((consumed / total) * 100),
        importProgressLabel(consumed, total, performance.now() - startedAt),
        t("import.import-dialog.import-now", { name: scanned.file.name })
      )
    if (batch.length >= flushSize) flush()
  }
  left ||= signal.reason === LEFT
  flush()
  summary.cancelled = consumed < total || left
  if (left) {
    const dropped = new Set(batch.map(r => r.id))
    summary.importedIds = summary.importedIds.filter(id => !dropped.has(id))
    summary.imported = summary.importedIds.length
  }
  // Photos that were never added: drop the files written for them. Someone leaving does not wait for that.
  const unused = Promise.all(pending.slice(consumed)).then(rest =>
    discard(projectId, [...batch, ...rest.flatMap(r => ("record" in r ? [r.record] : []))])
  )
  if (left) void unused.catch(() => undefined)
  else await unused
  markImport("end")
  if (left) return { summary, handedOver: false }
  await refreshRecentCount()
  // The photos are usable now. RAWs that came with edits (a sidecar) have those edits rendered into their thumbnails in
  // the background, as the last step of the same job; every other RAW shows its camera JPEG until it is opened.
  const editedRaws = summary.importedIds.filter(id =>
    useAppStore.getState().catalog.images.some(i => i.id === id && i.isRaw && i.processed)
  )
  if (editedRaws.length === 0 || summary.cancelled) return { summary, handedOver: false }
  state.status.patchOperation(opId, { stepIndex: 1 })
  warmLinearCaches(editedRaws, opId)
  return { summary, handedOver: true }
}
