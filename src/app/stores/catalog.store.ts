import type { StateCreator } from "zustand"
import type { AppStore, CatalogSlice } from "./types/stores.types"
import { createCollectionsPart } from "./catalog/collections.store"
import { createOrganisationPart } from "./catalog/organisation.store"
import { createPresetsPart } from "./catalog/presets.store"
import { createProjectPart } from "./project.store"
import { createSelectionPart } from "./catalog/selection.store"
import { createSyncPart } from "./catalog/sync.store"
import { createViewPart } from "./catalog/view.store"

export { DEFAULT_FILTER } from "./catalog/view.store"

type Creator = StateCreator<AppStore, [["zustand/immer", never]], [], CatalogSlice>

/**
 * The catalog slice: composed from focused parts, one per concern (each under 200 lines).
 * @param set - Zustand (immer) state setter.
 * @param get - Reads the current store state.
 * @param api - The store API.
 * @returns The catalog slice.
 */
export const createCatalogSlice: Creator = (set, get, api) => ({
  ...createProjectPart(set, get, api),
  ...createSelectionPart(set, get, api),
  ...createOrganisationPart(set, get, api),
  ...createCollectionsPart(set, get, api),
  ...createPresetsPart(set, get, api),
  ...createSyncPart(set, get, api),
  ...createViewPart(set, get, api)
})
