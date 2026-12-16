import { extractPanels, applyPartialSettings, keepPhotoMatch } from "@/shared/entities/edit-settings"
import { matchedExposure } from "@/shared/entities/helpers"
import { deepClone } from "@/core/helpers"
import { emit } from "@/shared/events"
import type { CatalogPart } from "../types"
import { ALL_SYNC_PANELS } from "./constants"
import { pushHistory } from "../helpers"

/**
 * Copy/paste and sync of develop settings between photos, and Match Total Exposures.
 * @param set - Zustand (immer) state setter.
 * @param get - Reads the current store state.
 * @returns The sync state and actions.
 */
export const createSyncPart: CatalogPart<
  | "matchTotalExposures"
  | "syncSettings"
  | "copiedEditSettings"
  | "copyEditSettings"
  | "pasteEditSettings"
  | "lastBatch"
  | "undoLastBatch"
> = (set, get) => {
  /**
   * Remembers the targets as they are now (immer records are immutable, so references are a snapshot).
   * @param label - What the batch did.
   * @param ids - The photos it is about to change.
   * @param at - The edit date it gives them.
   */
  const rememberBatch = (label: string, ids: string[], at: string): void => {
    set(s => {
      s.catalog.lastBatch = { label, at, before: get().catalog.images.filter(i => ids.includes(i.id)) }
      s.catalog.lastRemoval = null // one Undo level: the most recent action wins
    })
  }

  return {
    copiedEditSettings: null,
    lastBatch: null,

    undoLastBatch: () => {
      const batch = get().catalog.lastBatch
      if (!batch) return { undone: 0, skipped: 0 }
      const before = new Map(batch.before.map(i => [i.id, i]))
      const undone: string[] = []
      let skipped = 0
      set(s => {
        for (const img of s.catalog.images) {
          const old = before.get(img.id)
          if (!old) continue
          // Still the batch's own edit? Anything newer is the user's work and stays.
          if (img.editedAt !== batch.at || img.history[img.historyIndex]?.label !== batch.label) {
            skipped++
            continue
          }
          img.editSettings = keepPhotoMatch({ ...old.editSettings }, img.editSettings)
          img.masks = old.masks
          img.history = old.history
          img.historyIndex = old.historyIndex
          img.processed = old.processed
          img.editedAt = old.editedAt
          undone.push(img.id)
        }
        s.catalog.lastBatch = null
      })
      emit("images-changed", { ids: undone })
      return { undone: undone.length, skipped }
    },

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
      rememberBatch("Paste Settings", toIds, now)
      set(s => {
        for (const img of s.catalog.images) {
          if (!toIds.includes(img.id)) continue
          img.editSettings = deepClone(clip)
          img.processed = true
          img.editedAt = now
          pushHistory(img, "Paste Settings")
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
      const label = `Match Exposure to ${source.fileName}`
      const matchable = get().catalog.images.filter(
        i => toIds.includes(i.id) && i.id !== fromId && matchedExposure(reference, { exif: i.exif }) !== null
      )
      rememberBatch(
        label,
        matchable.map(i => i.id),
        now
      )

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
          pushHistory(img, label)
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
      const label = `Sync Settings from ${source.fileName}`
      rememberBatch(
        label,
        toIds.filter(id => id !== fromId),
        now
      )
      set(s => {
        for (const img of s.catalog.images) {
          if (!toIds.includes(img.id) || img.id === fromId) continue
          img.editSettings = applyPartialSettings(img.editSettings, partial)
          img.processed = true
          img.editedAt = now
          pushHistory(img, label)
        }
      })
      emit("images-changed", { ids: toIds })
    }
  }
}
