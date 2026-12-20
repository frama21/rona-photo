/** Pure filter/sort pipeline for grid & filmstrip (PRD FR-CAT-004, FR-META). */
import { labelFilterKey, type ImageRecord } from "@/core/entities/image-record"
import { evaluateSmartCollection } from "@/core/entities/project-db"
import type { Collection, SmartCollection } from "@/core/entities/project-db"
import type { FilterState, SortState } from "@/app/stores"

/**
 * Applies the Library filter: collection or smart collection, rating, label, flag, file type, keywords and search.
 * A label filter holds presets, "none" and `custom` (which matches every hex colour).
 * @param images - All photos.
 * @param filter - The filter state.
 * @param collections - The collections.
 * @param smartCollections - The smart collections.
 * @returns The matching photos.
 */
export function filterImages(
  images: ImageRecord[],
  filter: FilterState,
  collections: Collection[],
  smartCollections: SmartCollection[]
): ImageRecord[] {
  let result = images

  if (filter.collectionId) {
    const collection = collections.find(c => c.id === filter.collectionId)
    if (collection) {
      const idSet = new Set(collection.imageIds)
      result = result.filter(img => idSet.has(img.id))
    }
  }

  if (filter.smartCollectionId) {
    const sc = smartCollections.find(c => c.id === filter.smartCollectionId)
    if (sc) {
      const idSet = new Set(evaluateSmartCollection(result, sc).map(i => i.id))
      result = result.filter(img => idSet.has(img.id))
    }
  }

  if (filter.minRating > 0) {
    result = result.filter(img => img.rating >= filter.minRating)
  }
  if (filter.labels.length > 0) {
    result = result.filter(img => filter.labels.includes(labelFilterKey(img.colorLabel)))
  }
  if (filter.flags.length > 0) {
    result = result.filter(img => filter.flags.includes(img.flag))
  }
  if (filter.hideRejected) {
    result = result.filter(img => img.flag !== "reject")
  }
  if (filter.fileType !== "all") {
    result = result.filter(img => (filter.fileType === "raw" ? img.isRaw : !img.isRaw))
  }
  if (filter.search.trim()) {
    const q = filter.search.trim().toLowerCase()
    result = result.filter(
      img =>
        img.fileName.toLowerCase().includes(q) ||
        img.keywords.some(k => k.toLowerCase().includes(q)) ||
        (img.exif.camera ?? "").toLowerCase().includes(q) ||
        (img.exif.lens ?? "").toLowerCase().includes(q) ||
        (img.metadata.title ?? "").toLowerCase().includes(q) ||
        (img.metadata.caption ?? "").toLowerCase().includes(q)
    )
  }
  return result
}

/**
 * Sorts photos by the chosen field and direction (returns a new array).
 * @param images - The photos.
 * @param sort - Field and direction.
 * @returns The sorted photos.
 */
export function sortImages(images: ImageRecord[], sort: SortState): ImageRecord[] {
  const dir = sort.direction === "asc" ? 1 : -1
  return [...images].sort((a, b) => {
    switch (sort.field) {
      case "captureDate":
        return a.captureDate.localeCompare(b.captureDate) * dir
      case "importDate":
        return a.importDate.localeCompare(b.importDate) * dir
      case "fileName":
        return a.fileName.localeCompare(b.fileName, undefined, { numeric: true }) * dir
      case "rating":
        return (a.rating - b.rating) * dir
      case "editTime":
        // Never-edited photos fall back to import time, which keeps them in a
        // stable order among themselves instead of collapsing into one bucket.
        return (a.editedAt ?? a.importDate).localeCompare(b.editedAt ?? b.importDate) * dir
      case "custom":
        // Manual (in-collection) order is resolved in `visibleImages`; outside a
        // collection there is no manual order, so keep the input order stable.
        return 0
    }
  })
}

/**
 * The photos the grid and filmstrip show: filtered, then sorted.
 * @param images - All photos.
 * @param filter - The filter state.
 * @param sort - Field and direction.
 * @param collections - The collections.
 * @param smartCollections - The smart collections.
 * @returns The visible photos.
 */
export function visibleImages(
  images: ImageRecord[],
  filter: FilterState,
  sort: SortState,
  collections: Collection[],
  smartCollections: SmartCollection[]
): ImageRecord[] {
  const filtered = filterImages(images, filter, collections, smartCollections)
  // Manual order: sort by position within the active collection's imageIds.
  if (sort.field === "custom" && filter.collectionId) {
    const collection = collections.find(c => c.id === filter.collectionId)
    if (collection) {
      const pos = new Map(collection.imageIds.map((id, i) => [id, i]))
      const dir = sort.direction === "asc" ? 1 : -1
      return [...filtered].sort((a, b) => ((pos.get(a.id) ?? Infinity) - (pos.get(b.id) ?? Infinity)) * dir)
    }
  }
  return sortImages(filtered, sort)
}
