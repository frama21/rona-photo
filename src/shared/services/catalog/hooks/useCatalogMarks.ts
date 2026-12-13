import { useAppStore } from "@/app/stores"
import type { ImageRecord, Rating } from "@/shared/entities/image-record"

/**
 * What the Catalog group does for one photo: a change applies to every selected photo when this one is part of the
 * selection, and the controls lock when the shared catalog cannot be written.
 * @param image - The photo being shown.
 * @returns The lock flag and the three change handlers.
 */
export function useCatalogMarks(image: ImageRecord) {
  const locked = useAppStore(s => s.catalog.catalogStatus === "readonly" || s.catalog.catalogStatus === "corrupt")
  /**
   * The photos a change applies to.
   * @returns The selection when it holds this photo, else this photo.
   */
  const ids = (): string[] => {
    const { selectedImageIds } = useAppStore.getState().catalog
    return selectedImageIds.includes(image.id) && selectedImageIds.length > 1 ? selectedImageIds : [image.id]
  }
  return {
    locked,
    onRating: (r: Rating) => useAppStore.getState().catalog.setRating(ids(), r),
    onLabel: (l: ImageRecord["colorLabel"]) => useAppStore.getState().catalog.setColorLabel(ids(), l),
    onFlag: (f: ImageRecord["flag"]) => useAppStore.getState().catalog.setFlag(ids(), f)
  }
}
