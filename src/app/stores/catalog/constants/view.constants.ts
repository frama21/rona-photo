import type { FilterState } from "@/app/stores/types/stores.types"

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
