import {
  createCollectionsPart,
  createEditBatchPart,
  createOrganisationPart,
  createPresetsPart,
  createSelectionPart,
  createSyncPart,
  createViewPart
} from "./catalog"
import { createProjectPart } from "./project.store"
import type { CatalogSlice, SliceCreator } from "./types"

export { DEFAULT_FILTER } from "./catalog/constants"

/**
 * The catalog slice: composed from focused parts, one per concern (each under 200 lines).
 * @param set - Zustand (immer) state setter.
 * @param get - Reads the current store state.
 * @param api - The store API.
 * @returns The catalog slice.
 */
export const createCatalogSlice: SliceCreator<CatalogSlice> = (set, get, api) => ({
  ...createProjectPart(set, get, api),
  ...createSelectionPart(set, get, api),
  ...createOrganisationPart(set, get, api),
  ...createCollectionsPart(set, get, api),
  ...createPresetsPart(set, get, api),
  ...createSyncPart(set, get, api),
  ...createEditBatchPart(set, get, api),
  ...createViewPart(set, get, api)
})
