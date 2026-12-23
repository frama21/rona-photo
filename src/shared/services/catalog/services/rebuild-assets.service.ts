/**
 * Rebuilds the derived assets a project is missing on this device (ADR-0027). A project database is the source of truth,
 * but thumbnails, previews and the RAW linear caches live in this browser's storage, not in the folder: a project
 * opened from a folder moved from another device (or after the browser's storage was cleared) has photos and edits but
 * no thumbnails, and the signatures the database recorded point at files that do not exist here. Nothing would ever
 * regenerate them, so the grid would stay on placeholders. This finds the photos with no usable thumbnail, makes their
 * thumbnails and preview from the original (a RAW's embedded JPEG: fast), points them at the unedited generation so the
 * lazy regeneration brings the edited look, and starts the background warm-up of the RAWs.
 */

import { storage } from "@/core/storage/services"
import { useAppStore } from "@/app/stores"
import { DEFAULT_PREVIEW_RESOLUTION } from "@/app/config"
import { displayThumbName, SOURCE_SIG, type ImageRecord } from "@/core/entities/image-record"
import { rebuildThumbnails } from "@/core/project"
import { registerOperationCancel, unregisterOperationCancel } from "@/shared/services/operation-cancel.service"
import { warmLinearCaches } from "@/shared/services/processing/services/warmup.service"
import { isThumbnailCurrent } from "@/shared/services/processing/services/thumbnail.service"
import { requestStaleThumbnails } from "@/shared/services/processing/services/thumbnail-freshness.service"
import { trimLinearCache } from "@/shared/services/processing/services/linear-cache.service"
import { importProfile, sizesFor } from "@/shared/services/catalog/helpers"
import { t } from "@/shared/i18n"
import { REBUILD_LOOKUPS } from "../constants"
import { getOriginalBlob } from "./project.service"

/**
 * Whether the project is still the open one: ids, originals and signatures come from the store.
 * @param projectId - The project.
 * @returns False once another one is open.
 */
const isOpen = (projectId: string): boolean => useAppStore.getState().catalog.projectId === projectId

/**
 * Whether a photo's thumbnail file exists on this device.
 * @param projectId - The project.
 * @param id - The photo id.
 * @param sig - The generation.
 * @returns True when the file is there.
 */
async function hasThumbnail(projectId: string, id: string, sig: string): Promise<boolean> {
  return (await storage.readAsset(projectId, "thumbnails", displayThumbName(id, sig), "md")) !== null
}

/**
 * The thumbnail generation recorded for a photo.
 * @param id - The photo id.
 * @returns Its signature.
 */
const recordedSig = (id: string): string => useAppStore.getState().catalog.thumbSigs[id] ?? SOURCE_SIG

/**
 * Whether a photo has no thumbnail here. One whose recorded generation is missing but whose unedited one exists is
 * pointed at the unedited one on the way (the edited look regenerates lazily).
 * @param projectId - The project.
 * @param image - The photo.
 * @returns True when it is to be rebuilt.
 */
async function lacksThumbnail(projectId: string, image: ImageRecord): Promise<boolean> {
  if (image.missing || image.unsupported || image.enhanced) return false
  const sig = recordedSig(image.id)
  if (await hasThumbnail(projectId, image.id, sig)) return false
  if (sig === SOURCE_SIG || !(await hasThumbnail(projectId, image.id, SOURCE_SIG))) return true
  if (isOpen(projectId)) useAppStore.getState().catalog.setThumbSig(image.id, SOURCE_SIG)
  return false
}

/**
 * The photos of the open project that have no thumbnail here, in catalog order.
 * @param projectId - The project.
 * @param signal - Aborted to stop looking.
 * @returns The photos to rebuild.
 */
async function findMissing(projectId: string, signal: AbortSignal): Promise<ImageRecord[]> {
  const { images } = useAppStore.getState().catalog
  const missing: ImageRecord[] = []
  for (let i = 0; i < images.length && !signal.aborted && isOpen(projectId); i += REBUILD_LOOKUPS) {
    const chunk = images.slice(i, i + REBUILD_LOOKUPS)
    const lacks = await Promise.all(chunk.map(image => lacksThumbnail(projectId, image)))
    missing.push(...chunk.filter((_, n) => lacks[n]))
  }
  return missing
}

/**
 * Takes the next photo to rebuild: one whose cell is on screen (grid, filmstrip) before the rest in catalog order. Asked
 * again for every photo, so scrolling or opening another collection moves the order.
 * @param projectId - The project.
 * @param todo - The photos left, by the thumbnail file their cells wait for (the taken one is removed).
 * @returns The photo, or undefined when none is left.
 */
function takeNext(projectId: string, todo: Map<string, ImageRecord>): ImageRecord | undefined {
  const onScreen = storage.watchedAssets(projectId, "thumbnails").find(name => todo.has(name))
  const [name, image] = onScreen ? [onScreen, todo.get(onScreen)] : (todo.entries().next().value ?? [])
  if (name) todo.delete(name)
  return image
}

/**
 * Makes one photo's thumbnails and preview from its original.
 * @param projectId - The project.
 * @param image - The photo.
 * @param previewResolution - Long edge of the preview.
 * @returns True when they were written (false when the original is unreachable or cannot be decoded).
 */
async function rebuildOne(projectId: string, image: ImageRecord, previewResolution: number): Promise<boolean> {
  if (!isOpen(projectId)) return false
  const original = await getOriginalBlob(image)
  if (!original || !isOpen(projectId)) return false
  try {
    await rebuildThumbnails(projectId, image, original, previewResolution, sizesFor(previewResolution))
    // The unedited generation now exists; requestStaleThumbnails then paints the edits over it.
    if (isOpen(projectId)) useAppStore.getState().catalog.setThumbSig(image.id, SOURCE_SIG)
    return true
  } catch {
    return false // an undecodable original: the photo stays as it is, the others go on
  }
}

/**
 * Rebuilds the thumbnails and previews the open project is missing on this device, then warms the RAWs' linear caches
 * in the background. Cheap when nothing is missing (one file lookup per photo). Progress and a cancel are in the status
 * bar; photos already rebuilt stay. The photos on screen come first ({@link takeNext}).
 * @returns How many photos were rebuilt.
 */
export async function rebuildMissingAssets(): Promise<number> {
  const state = useAppStore.getState()
  const projectId = state.catalog.projectId
  if (!projectId) return 0
  const controller = new AbortController()
  void trimLinearCache(projectId) // a project opened from before ADR-0033 may hold a linear cache for every RAW
  const missing = await findMissing(projectId, controller.signal)
  if (!isOpen(projectId)) return 0
  if (missing.length === 0) {
    requestStaleThumbnails()
    warmRaws(projectId)
    return 0
  }

  const opId = `rebuild-${Date.now()}`
  registerOperationCancel(opId, () => controller.abort())
  state.status.startOperation(
    opId,
    t("import.import-dialog.rebuilding-progress", { done: 0, total: missing.length })
  )
  state.status.markCancellable(opId)
  state.status.patchOperation(opId, {
    detail: t("import.import-dialog.rebuild-detail"),
    steps: [t("import.import-dialog.step-rebuild"), t("import.import-dialog.step-prepare")],
    stepIndex: 0
  })
  const previewResolution = state.catalog.projectSettings.previewResolution || DEFAULT_PREVIEW_RESOLUTION
  const { concurrency } = importProfile()
  const todo = new Map(missing.map(image => [displayThumbName(image.id, recordedSig(image.id)), image]))
  let done = 0
  let rebuilt = 0
  /** Rebuilds photos one after the other until none is left or the job is stopped. */
  const work = async (): Promise<void> => {
    while (!controller.signal.aborted && isOpen(projectId)) {
      const image = takeNext(projectId, todo)
      if (!image) return
      if (await rebuildOne(projectId, image, previewResolution)) rebuilt++
      done++
      useAppStore
        .getState()
        .status.updateOperation(
          opId,
          Math.round((done / missing.length) * 100),
          t("import.import-dialog.rebuilding-progress", { done, total: missing.length }),
          t("import.import-dialog.import-now", { name: image.fileName })
        )
    }
  }
  try {
    await Promise.all(Array.from({ length: concurrency }, work))
  } catch (err) {
    controller.abort() // the other workers end with the photo they are on
    unregisterOperationCancel(opId)
    useAppStore.getState().status.completeOperation(opId)
    throw err
  }
  unregisterOperationCancel(opId)
  // Rebuilt photos sit on the unedited generation: edited ones get a real regeneration (ADR-0048).
  if (isOpen(projectId)) requestStaleThumbnails()
  // Carry on into the background preparation as the last step of the same job, or end it when there is none.
  if (!warmRaws(projectId, opId)) useAppStore.getState().status.completeOperation(opId)
  return rebuilt
}

/**
 * Starts the background warm-up of the project's edited RAWs whose thumbnail is behind. A RAW's edited look can only be
 * drawn from its linear source, so until that exists its Library thumbnail is the unedited camera JPEG. Unedited RAWs
 * keep the camera JPEG and are decoded when opened (ADR-0033). The warm-up reports to `opId` (the rebuild it follows)
 * or, without one, to a job of its own.
 * @param projectId - The project the RAWs belong to.
 * @param opId - The running operation to continue, if any.
 * @returns Whether there was anything to warm (false: nothing started, an operation passed in is still to be ended).
 */
function warmRaws(projectId: string, opId?: string): boolean {
  const c = useAppStore.getState().catalog
  if (c.projectId !== projectId) return false
  const raws = c.images.filter(i => i.isRaw && !i.missing && !i.unsupported && !i.enhanced)
  const ids = raws.filter(i => i.processed && !isThumbnailCurrent(i)).map(i => i.id)
  if (ids.length === 0) return false
  const id = opId ?? `prepare-${Date.now()}`
  const status = useAppStore.getState().status
  if (opId) {
    status.patchOperation(opId, { stepIndex: 1 })
  } else {
    status.startOperation(id, t("import.import-dialog.prepare-progress", { done: 0, total: ids.length }))
    status.patchOperation(id, { steps: [t("import.import-dialog.step-prepare")], stepIndex: 0 })
  }
  warmLinearCaches(ids, id)
  return true
}
