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
 * Project presets and export presets.
 * @param set - Zustand (immer) state setter.
 * @returns The preset actions.
 */
export const createPresetsPart: Part<
  "addPreset" | "deletePreset" | "addExportPreset" | "deleteExportPreset"
> = set => ({
  addPreset: preset => {
    set(s => {
      s.catalog.presets.push(preset)
    })
  },

  deletePreset: id => {
    set(s => {
      s.catalog.presets = s.catalog.presets.filter(p => p.id !== id)
    })
  },

  addExportPreset: preset => {
    set(s => {
      s.catalog.exportPresets.push(preset)
    })
  },

  deleteExportPreset: id => {
    set(s => {
      s.catalog.exportPresets = s.catalog.exportPresets.filter(p => p.id !== id)
    })
  }
})
