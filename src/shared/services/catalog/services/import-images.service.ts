/**
 * The app's side of an import (PRD FR-CAT-002): operation status, toasts and progress texts around the pipeline of
 * core/project, which runs one import at a time and adds photos in order.
 */

import { isRawName } from "@/core/storage/helpers"
import type { ScannedFile } from "@/core/storage/types"
import {
  applySidecarFiles,
  createFolderOriginals,
  createImportQueue,
  emptyImportSummary,
  importInOrder,
  importPhoto,
  IMPORT_LEFT,
  type OriginalKeeper,
  type SidecarRules
} from "@/core/project"
import type { ImageRecord } from "@/core/entities/image-record"
import {
  DEFAULT_PREVIEW_RESOLUTION,
  MAX_CATALOG_SIZE,
  MAX_JSON_DEPTH,
  MAX_PRESET_JSON_BYTES,
  MAX_XMP_BYTES
} from "@/app/config"
import { uuid, markImport } from "@/shared/helpers"
import { isWithinJsonDepth } from "@/shared/services/input-limits.service"
import { useAppStore } from "@/app/stores"
import { refreshRecentCount } from "./project.service"
import { getProjectDirHandle } from "./project-registry.service"
import type { ImportOptions, ImportSummary } from "@/shared/services/catalog/types"
import { registerOperationCancel, unregisterOperationCancel } from "@/shared/services/operation-cancel.service"
import { importProfile, importProgressLabel, sizesFor } from "@/shared/services/catalog/helpers"
import { t } from "@/shared/i18n"
import { toast } from "@/shared/components/ui"
import { warmLinearCaches } from "@/shared/services/processing/services/warmup.service"

/**
 * The limits a sidecar is read under (SRS-NFR-018).
 * @returns The rules of core/project's sidecar reader.
 */
function sidecarRules(): SidecarRules {
  return {
    maxRonaBytes: MAX_PRESET_JSON_BYTES,
    maxXmpBytes: MAX_XMP_BYTES,
    isShallow: value => isWithinJsonDepth(value, MAX_JSON_DEPTH),
    newId: uuid
  }
}

/**
 * Hydrates a freshly-built record from a sibling develop sidecar found at import.
 * @param record - The new photo record (mutated).
 * @param sidecar - The `.rona.json` and/or `.xmp` found next to the photo.
 * @param sidecar.rona - The `.rona.json`.
 * @param sidecar.xmp - The `.xmp`.
 * @returns Resolves when applied.
 */
export function applySidecar(record: ImageRecord, sidecar: { rona?: File; xmp?: File }): Promise<void> {
  return applySidecarFiles(record, sidecar, sidecarRules())
}

/**
 * How a folder project gets the originals into its folder.
 * @param projectId - The project.
 * @param readOnly - Whether it opened read-only: its folder is then not written.
 * @returns The keeper; without a folder to write it refuses every photo.
 */
function folderOriginals(projectId: string, readOnly: boolean): OriginalKeeper {
  const folder = readOnly ? null : getProjectDirHandle(projectId)
  if (folder) return createFolderOriginals(folder)
  return {
    /** Refuses: a photo whose original cannot be put in the folder is not recorded. */
    keep: async () => {
      throw new Error(t("import.import-dialog.folder-not-writable"))
    },
    /** Nothing was written. */
    undo: async () => undefined
  }
}

const imports = createImportQueue()
let nextImport = 0

/**
 * Whether files are being imported into the open project (or wait to be).
 * @returns True while they are.
 */
export function isImporting(): boolean {
  return imports.has(useAppStore.getState().catalog.projectId)
}

/** Stops every import because its project is being left. Photos already in the Library stay. */
export function stopImport(): void {
  imports.stop()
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
  if (imports.busy()) {
    status.startOperation(opId, t("import.import-dialog.import-waiting", { count: files.length }))
    status.markCancellable(opId)
  }
  registerOperationCancel(opId, abort)
  let handedOver = false
  try {
    const run = await imports.run(opId, projectId, controller, () =>
      importNow(files, options, { opId, projectId, signal: controller.signal })
    )
    handedOver = run.handedOver
    return run.summary
  } finally {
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

  if (signal.reason === IMPORT_LEFT || state.catalog.projectId !== projectId)
    return { summary: { ...emptyImportSummary(), cancelled: true }, handedOver: false }

  const existingCount = state.catalog.images.length
  const capacity = MAX_CATALOG_SIZE - existingCount
  const queue = files.slice(0, Math.max(capacity, 0))
  // Never cut silently: one info toast says how many were left out.
  if (queue.length < files.length)
    toast({
      type: "info",
      title: t("catalog.limit-toast", { count: files.length - queue.length, limit: MAX_CATALOG_SIZE })
    })
  if (queue.length === 0) return { summary: emptyImportSummary(), handedOver: false }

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
  const photo = {
    projectId,
    copyOriginal,
    previewResolution,
    sizes: sizesFor(previewResolution),
    rules: sidecarRules()
  }
  const { summary, left } = await importInOrder(queue, {
    projectId,
    signal,
    knownHashes: new Set(state.catalog.images.map(img => img.phash).filter(h => h.length > 0)),
    skipDuplicates: options.skipDuplicates,
    concurrency,
    process: scanned => importPhoto(scanned, photo),
    originals:
      state.catalog.projectMode === "directory" ? folderOriginals(projectId, state.catalog.readOnly) : undefined,
    add: records => useAppStore.getState().catalog.addImages(records, projectId),
    onProgress: (consumed, name) =>
      useAppStore
        .getState()
        .status.updateOperation(
          opId,
          Math.round((consumed / total) * 100),
          importProgressLabel(consumed, total, performance.now() - startedAt),
          t("import.import-dialog.import-now", { name })
        )
  })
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
