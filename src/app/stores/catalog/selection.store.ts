import type { StateCreator } from "zustand"
import type { AppStore, CatalogSlice } from "../types/stores.types"

/** A slice part: a subset of the catalog slice's state and actions, composed by `../catalog.store`. */
type Part<K extends keyof CatalogSlice> = StateCreator<
  AppStore,
  [["zustand/immer", never]],
  [],
  Pick<CatalogSlice, K>
>

/**
 * Selection semantics (click, toggle, range, select all).
 * @param set - Zustand (immer) state setter.
 * @returns The selection state and actions.
 */
export const createSelectionPart: Part<
  | "selectedImageIds"
  | "activeImageId"
  | "selectImage"
  | "setActiveImage"
  | "focusImage"
  | "toggleSelection"
  | "rangeSelectTo"
  | "selectAll"
  | "clearSelection"
> = set => ({
  selectedImageIds: [],

  activeImageId: null,

  selectImage: id =>
    set(s => {
      s.catalog.selectedImageIds = [id]
      s.catalog.activeImageId = id
    }),

  focusImage: id =>
    set(s => {
      s.catalog.activeImageId = id
    }),

  setActiveImage: id =>
    set(s => {
      s.catalog.activeImageId = id
      if (id && !s.catalog.selectedImageIds.includes(id)) {
        s.catalog.selectedImageIds = [id]
      }
    }),

  toggleSelection: id =>
    set(s => {
      const idx = s.catalog.selectedImageIds.indexOf(id)
      if (idx >= 0) s.catalog.selectedImageIds.splice(idx, 1)
      else s.catalog.selectedImageIds.push(id)
      s.catalog.activeImageId = id
    }),

  rangeSelectTo: (id, visibleIds) =>
    set(s => {
      const anchor = s.catalog.activeImageId ?? visibleIds[0]
      const from = visibleIds.indexOf(anchor)
      const to = visibleIds.indexOf(id)
      if (from < 0 || to < 0) return
      const [lo, hi] = from <= to ? [from, to] : [to, from]
      const range = visibleIds.slice(lo, hi + 1)
      const merged = new Set([...s.catalog.selectedImageIds, ...range])
      s.catalog.selectedImageIds = [...merged]
    }),

  selectAll: visibleIds =>
    set(s => {
      s.catalog.selectedImageIds = [...visibleIds]
    }),

  clearSelection: () =>
    set(s => {
      s.catalog.selectedImageIds = []
    })
})
