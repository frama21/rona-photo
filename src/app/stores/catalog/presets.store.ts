import type { CatalogPart } from "../types/slice.types"

/**
 * Project presets and export presets.
 * @param set - Zustand (immer) state setter.
 * @returns The preset actions.
 */
export const createPresetsPart: CatalogPart<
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
