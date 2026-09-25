import type { StateCreator } from "zustand"
import { extractPanels, applyPartialSettings, PANEL_FIELDS } from "@/shared/entities/edit-settings"
import type { PanelKey } from "@/shared/entities/edit-settings"
import { matchedExposure } from "@/shared/entities/helpers/exposure-match.helper"
import { deepClone } from "@/core/helpers"
import { emit } from "@/shared/events"
import type { AppStore, CatalogSlice } from "../types/stores.types"

/** A slice part: a subset of the catalog slice's state and actions, composed by `../catalog.store`. */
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
    })
    emit("images-changed", { ids: toIds })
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
    })
    // Keep the open editor honest if it was one of the targets.
    emit("images-changed", { ids: toIds })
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
    })
    emit("images-changed", { ids: toIds })
  }
})
