import type { CatalogPart } from "../types/slice.types"
import { DEFAULT_FILTER } from "./constants/view.constants"

/**
 * Library filter, sort, view mode and compare state.
 * @param set - Zustand (immer) state setter.
 * @returns The view state and actions.
 */
export const createViewPart: CatalogPart<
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
