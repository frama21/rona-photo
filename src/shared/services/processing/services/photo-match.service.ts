/** Photo match (ADR-0032) in the app: core's rules (core/render) over the catalog store. */
import type { ImageRecord } from "@/core/entities/image-record"
import type { PhotoLook } from "@/core/entities/edit-settings"
import type { LinearImage } from "@/core/color/types"
import { applyPhotoLook } from "@/core/render/helpers"
import { storePhotoLook as storeLook } from "@/core/render/services"
import type { PhotoLookIo } from "@/core/render/types"
import { useAppStore } from "@/app/stores"
import { uuid } from "@/shared/helpers"

export { fitPhotoLook, shouldMatch } from "@/core/render/helpers"

/**
 * Writes a fit's result onto a record (core's `applyPhotoLook`).
 * @param record - The record (a draft, mutated in place).
 * @param look - The fit's result, or null when nothing was found.
 * @returns Whether the record was changed.
 */
export function applyPhotoLookToRecord(record: ImageRecord, look: PhotoLook | null): boolean {
  return applyPhotoLook(record, look, uuid)
}

/**
 * Whether a photo is the one open in Develop. Develop fits that photo itself and keeps its settings in its own store, so
 * a record changed under it would be written over by the next edit.
 * @param image - The photo.
 * @returns True while Develop shows it.
 */
function openInDevelop(image: ImageRecord): boolean {
  const { ui, catalog } = useAppStore.getState()
  return ui.view === "develop" && catalog.activeImageId === image.id
}

const io: PhotoLookIo = {
  projectId: () => useAppStore.getState().catalog.projectId,
  openInDevelop,
  apply: (imageId, look) => {
    let changed = false
    useAppStore.setState(a => {
      const img = a.catalog.images.find(i => i.id === imageId)
      if (img) changed = applyPhotoLookToRecord(img, look)
    })
    return changed
  }
}

/**
 * Fits a RAW's default profile to its camera preview and stores the result on its catalog record, outside Develop (the
 * warm-up, the thumbnails).
 * @param image - The photo.
 * @param linear - Its linear source.
 * @param projectId - The project both were read from: nothing is stored once another one is open.
 * @returns Whether the record changed.
 */
export function storePhotoLook(
  image: ImageRecord,
  linear: LinearImage,
  projectId = useAppStore.getState().catalog.projectId
): Promise<boolean> {
  return storeLook(image, linear, projectId, io)
}
