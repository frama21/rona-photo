import type { StateCreator } from "zustand"
import { extractPanels, applyPartialSettings, PANEL_FIELDS } from "@/shared/entities/edit-settings"
import type { PanelKey } from "@/shared/entities/edit-settings"
import { matchedExposure } from "@/shared/entities/exposure-match"
import { deepClone } from "@/engine/util"
import type { AppStore, CatalogSlice } from "../../types"

/** A slice part: a subset of the catalog slice's state and actions, composed by `../catalog-slice`. */
type Part<K extends keyof CatalogSlice> = StateCreator<
  AppStore,
  [["zustand/immer", never]],
  [],
  Pick<CatalogSlice, K>
>

/** Sync edits between photos (FR-PRE-003): selective sync and Match Total Exposures. */
const ALL_SYNC_PANELS: PanelKey[] = (Object.keys(PANEL_FIELDS) as PanelKey[]).filter(
  p => p !== "crop" && p !== "retouch"
)

/**
 * Copy/paste and sync of develop settings between photos, and Match Total Exposures.
 * @param set - Zustand (immer) state setter.
 * @param get - Reads the current store state.
 * @returns The sync state and actions.
 */
export const createSyncPart: Part<
  "matchTotalExposures" | "syncSettings" | "copiedEditSettings" | "copyEditSettings" | "pasteEditSettings"
> = (set, get) => ({
  copiedEditSettings: null,

  copyEditSettings: fromId => {
    const source = get().catalog.images.find(i => i.id === fromId)
    if (!source) return
    set(s => {
      s.catalog.copiedEditSettings = deepClone(source.editSettings)
    })
  },

  pasteEditSettings: toIds => {
    const clip = get().catalog.copiedEditSettings
    if (!clip) return
    const now = new Date().toISOString()
    set(s => {
      for (const img of s.catalog.images) {
        if (!toIds.includes(img.id)) continue
        img.editSettings = deepClone(clip)
        img.processed = true
        img.editedAt = now
      }
      // If the currently edited image was a paste target, refresh the editor copy
      if (s.editor.editingImageId && toIds.includes(s.editor.editingImageId)) {
        const img = s.catalog.images.find(i => i.id === s.editor.editingImageId)
        if (img) {
          s.editor.editSettings = deepClone(img.editSettings)
          s.editor.renderVersion++
        }
      }
    })
  },

  matchTotalExposures: (fromId, toIds) => {
    const source = get().catalog.images.find(i => i.id === fromId)
    if (!source) return { matched: 0, skipped: 0 }

    const reference = { exif: source.exif, exposure: source.editSettings.exposure }
    const now = new Date().toISOString()
    let matched = 0
    let skipped = 0

    set(s => {
      for (const img of s.catalog.images) {
        if (!toIds.includes(img.id) || img.id === fromId) continue
        const exposure = matchedExposure(reference, { exif: img.exif })
        if (exposure === null) {
          skipped++
          continue
        }
        img.editSettings.exposure = exposure
        img.processed = true
        img.editedAt = now
        matched++
      }
      // Keep the open editor honest if it was one of the targets.
      if (s.editor.editingImageId && toIds.includes(s.editor.editingImageId)) {
        const img = s.catalog.images.find(i => i.id === s.editor.editingImageId)
        if (img) {
          s.editor.editSettings.exposure = img.editSettings.exposure
          s.editor.renderVersion++
        }
      }
    })
    return { matched, skipped }
  },

  syncSettings: (fromId, toIds, panels) => {
    const source = get().catalog.images.find(i => i.id === fromId)
    if (!source) return
    const partial = extractPanels(source.editSettings, panels ?? ALL_SYNC_PANELS)
    const now = new Date().toISOString()
    set(s => {
      for (const img of s.catalog.images) {
        if (!toIds.includes(img.id) || img.id === fromId) continue
        img.editSettings = applyPartialSettings(img.editSettings, partial)
        img.processed = true
        img.editedAt = now
      }
      // If the currently edited image was a sync target, refresh the editor copy
      if (s.editor.editingImageId && toIds.includes(s.editor.editingImageId)) {
        const img = s.catalog.images.find(i => i.id === s.editor.editingImageId)
        if (img) {
          s.editor.editSettings = deepClone(img.editSettings)
          s.editor.renderVersion++
        }
      }
    })
  }
})
