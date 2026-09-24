import type { StateCreator } from "zustand"
import type { AppStore, CatalogSlice } from "../types"
import { createCollectionsPart } from "./catalog/collections"
import { createOrganisationPart } from "./catalog/organisation"
import { createPresetsPart } from "./catalog/presets"
import { createProjectPart } from "./catalog/project"
import { createSelectionPart } from "./catalog/selection"
import { createSyncPart } from "./catalog/sync"
import { createViewPart } from "./catalog/view"

export { DEFAULT_FILTER } from "./catalog/view"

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
