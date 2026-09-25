import type { StateCreator } from "zustand"
import type { AppStore, CatalogSlice, FilterState } from "../types/stores.types"

/** A slice part: a subset of the catalog slice's state and actions, composed by `../catalog.store`. */
type Part<K extends keyof CatalogSlice> = StateCreator<
  AppStore,
  [["zustand/immer", never]],
  [],
  Pick<CatalogSlice, K>
>

/** Filter, sort, view mode and grid size (transient UI state, never persisted with the project). */
export const DEFAULT_FILTER: FilterState = {
  minRating: 0,
  labels: [],
  flags: [],
  search: "",
  fileType: "all",
  collectionId: null,
  smartCollectionId: null,
  hideRejected: false
}

/**
 * Library filter, sort, view mode and compare state.
 * @param set - Zustand (immer) state setter.
 * @returns The view state and actions.
 */
export const createViewPart: Part<
  | "filter"
  | "sort"
  | "view"
  | "gridThumbSize"
  | "setFilter"
  | "resetFilter"
  | "setSort"
  | "setView"
  | "setGridThumbSize"
> = set => ({
  filter: { ...DEFAULT_FILTER },

  sort: { field: "importDate", direction: "desc" },

  view: "grid",

  gridThumbSize: "medium",

  setFilter: filter =>
    set(s => {
      Object.assign(s.catalog.filter, filter)
    }),

  resetFilter: () =>
    set(s => {
      s.catalog.filter = { ...DEFAULT_FILTER }
    }),

  setSort: sort =>
    set(s => {
      Object.assign(s.catalog.sort, sort)
    }),

  setView: view =>
    set(s => {
      s.catalog.view = view
    }),

  setGridThumbSize: size =>
    set(s => {
      s.catalog.gridThumbSize = size
    })
})
