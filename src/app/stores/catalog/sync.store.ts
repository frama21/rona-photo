import { extractPanels, applyPartialSettings } from "@/shared/entities/edit-settings"
import { matchedExposure } from "@/shared/entities/helpers/exposure-match.helper"
import { deepClone } from "@/core/helpers"
import { emit } from "@/shared/events"
import type { CatalogPart } from "../types/slice.types"
import { ALL_SYNC_PANELS } from "./constants/sync.constant"
import { HISTORY_LIMIT } from "@/app/config/app.config"
import { uuid } from "@/shared/helpers/uuid.helper"
import type { ImageRecord } from "@/shared/entities/image-record"

/**
 * Records a batch edit as a history step on a target (after its settings changed), so Develop's undo on that photo
 * steps back over exactly the batch edit. Mirrors the editor's commitHistory: truncate the redo branch, then push.
 * @param img - The target (immer draft).
 * @param label - The history label.
 */
function pushHistory(img: ImageRecord, label: string): void {
  img.history = img.history.slice(0, img.historyIndex + 1)
  img.history.push({
    id: uuid(),
    label,
    at: new Date().toISOString(),
    settings: deepClone(img.editSettings),
    masks: deepClone(img.masks)
  })
  if (img.history.length > HISTORY_LIMIT) img.history = img.history.slice(img.history.length - HISTORY_LIMIT)
  img.historyIndex = img.history.length - 1
}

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
   */
  const rememberBatch = (label: string, ids: string[]): void => {
    set(s => {
      s.catalog.lastBatch = { label, before: get().catalog.images.filter(i => ids.includes(i.id)) }
      s.catalog.lastRemoval = null // one Undo level: the most recent action wins
    })
  }

  return {
    copiedEditSettings: null,
    lastBatch: null,

    undoLastBatch: () => {
      const batch = get().catalog.lastBatch
      if (!batch) return 0
      const before = new Map(batch.before.map(i => [i.id, i]))
      set(s => {
        s.catalog.images = s.catalog.images.map(img => before.get(img.id) ?? img)
        s.catalog.lastBatch = null
      })
      emit("images-changed", { ids: [...before.keys()] })
      return before.size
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
      rememberBatch("Paste Settings", toIds)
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
      rememberBatch(
        label,
        toIds.filter(id => id !== fromId)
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
        toIds.filter(id => id !== fromId)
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
