/** The app's edit sources: core's `EditSourceLoader` (core/render) over the catalog store and project files. */
import { DEFAULT_PREVIEW_RESOLUTION } from "@/app/config"
import { useAppStore } from "@/app/stores"
import type { ImageRecord } from "@/core/entities/image-record"
import { EditSourceLoader, type EditSource, type OpenedSource } from "@/core/render"
import { importProfile } from "@/shared/services/catalog/helpers/import-profile.helpers"
import { getOriginalBlob } from "../../catalog/services/project.service"
import { setEmbeddedPreview } from "./embedded-preview.service"
import { loadCachedLinear, trimLinearCache } from "./linear-cache.service"
import { storePhotoLook } from "./photo-match.service"
import { thumbnailPort } from "./thumbnail-port.service"

const loader = new EditSourceLoader({
  projectId: () => useAppStore.getState().catalog.projectId,
  record: id => useAppStore.getState().catalog.images.find(i => i.id === id),
  // Follows Settings ▸ Preview resolution.
  previewSize: () =>
    useAppStore.getState().catalog.projectSettings.previewResolution || DEFAULT_PREVIEW_RESOLUTION,
  constrained: () => importProfile().concurrency === 1,
  originalBlob: image => getOriginalBlob(image),
  setAsShot: (id, asShot) => useAppStore.getState().catalog.updateImage(id, { asShot }),
  setEmbeddedPreview,
  loadLinear: (projectId, image) => loadCachedLinear(projectId, image),
  trimLinear: (projectId, imageId) => trimLinearCache(projectId, imageId),
  storeLook: (image, linear, projectId) => storePhotoLook(image, linear, projectId),
  thumbnails: () => thumbnailPort()
})

/**
 * What Develop edits (`EditSourceLoader.load`).
 * @param image - The photo.
 * @returns The edit source, or null when the photo can't be loaded.
 */
export function loadEditSource(image: ImageRecord): Promise<EditSource | null> {
  return loader.load(image)
}

/**
 * What Develop needs to start editing a photo (`EditSourceLoader.open`).
 * @param image - The photo.
 * @param signal - Aborted when the open is superseded.
 * @returns The opened source, or null when the photo can't be loaded.
 */
export function openEditSource(image: ImageRecord, signal?: AbortSignal): Promise<OpenedSource | null> {
  return loader.open(image, signal)
}

/**
 * Gets a photo next to the open one ready (`EditSourceLoader.prefetch`).
 * @param image - The neighbouring photo.
 * @param signal - Aborted when the photo is no longer a neighbour.
 * @returns When done.
 */
export function prefetchEditSource(image: ImageRecord, signal?: AbortSignal): Promise<void> {
  return loader.prefetch(image, signal)
}

/**
 * Brings an edited RAW's thumbnail up to date in the background (`EditSourceLoader.warm`).
 * @param image - The photo.
 * @param signal - Aborted when the warm-up is superseded.
 * @returns True when the photo was handled.
 */
export function warmEditSource(image: ImageRecord, signal?: AbortSignal): Promise<boolean> {
  return loader.warm(image, signal)
}

/**
 * The bitmap Develop's 8-bit consumers use (`EditSourceLoader.bitmapFor`).
 * @param image - The photo.
 * @returns The bitmap, or null when the photo can't be loaded.
 */
export function loadEditBitmap(image: ImageRecord): Promise<ImageBitmap | null> {
  return loader.bitmapFor(image)
}

/**
 * Forgets a photo's cached edit source and closes its bitmaps.
 * @param imageId - The photo id.
 */
export function evictEditBitmap(imageId: string): void {
  loader.evict(imageId)
}

/** Frees every cached source (the project was closed). */
export function disposeEditSources(): void {
  loader.dispose()
}
