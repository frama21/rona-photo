/** The app's thumbnail queue: core's `ThumbnailQueue` (core/render) over the catalog store. */
import { useAppStore } from "@/app/stores"
import type { ImageRecord } from "@/core/entities/image-record"
import { ThumbnailQueue } from "@/core/render/services"
import { importProfile } from "@/shared/services/catalog/helpers/import-profile.helpers"
import { loadCachedLinear } from "./linear-cache.service"
import { storePhotoLook } from "./photo-match.service"
import { warmEditSource } from "./preview-loader.service"
import { setThumbnailPort } from "./thumbnail-port.service"

const queue = new ThumbnailQueue({
  projectId: () => useAppStore.getState().catalog.projectId,
  record: id => useAppStore.getState().catalog.images.find(i => i.id === id),
  generation: id => useAppStore.getState().catalog.thumbSigs[id],
  setGeneration: (id, sig) => useAppStore.getState().catalog.setThumbSig(id, sig),
  gpuPreference: () => useAppStore.getState().ui.gpuBackend,
  // Gate on a RUNNING op, not an empty list — completeOperation leaves finished
  // ops in the array as {state:'done'}, so "empty" never becomes true again.
  busy: () => useAppStore.getState().status.operations.some(op => op.state === "running" && !op.background),
  constrained: () => importProfile().concurrency === 1,
  loadLinear: (projectId, image) => loadCachedLinear(projectId, image),
  storeLook: (image, linear, projectId) => storePhotoLook(image, linear, projectId),
  warm: image => warmEditSource(image)
})

/**
 * Whether the thumbnail on disk shows the photo as it is now (`ThumbnailQueue.isCurrent`).
 * @param image - The photo.
 * @param onDisk - The signature of the generation on disk (the catalog's by default).
 * @returns True when nothing is to be rendered.
 */
export function isThumbnailCurrent(image: ImageRecord, onDisk?: string): boolean {
  return queue.isCurrent(image, onDisk)
}

/**
 * Renders an image's thumbnail now (`ThumbnailQueue.renderNow`).
 * @param image - The photo, as it is now in the catalog.
 * @returns True when the thumbnail matches the record.
 */
export function renderThumbnailNow(image: ImageRecord): Promise<boolean> {
  return queue.renderNow(image)
}

/**
 * Marks an image's thumbnail as wanted (`ThumbnailQueue.request`).
 * @param image - The photo.
 * @param pinned - Keep the job when the cell scrolls away.
 */
export function requestThumbnail(image: ImageRecord, pinned = false): void {
  queue.request(image, pinned)
}

/**
 * Clears an image's failures and re-enqueues it (`ThumbnailQueue.invalidate`).
 * @param image - The photo.
 */
export function invalidateThumbnail(image: ImageRecord): void {
  queue.invalidate(image)
}

/**
 * Balances requestThumbnail (call on cell unmount).
 * @param imageId - The photo id.
 */
export function releaseThumbnail(imageId: string): void {
  queue.release(imageId)
}

/** Drops the waiting thumbnails and frees the offscreen renderer once the running one ended (call on project close). */
export function disposeThumbnailRenderer(): void {
  queue.dispose()
}

setThumbnailPort({ invalidate: invalidateThumbnail, isCurrent: isThumbnailCurrent, renderNow: renderThumbnailNow })
