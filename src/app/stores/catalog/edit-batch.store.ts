import { deepClone } from "@/core/helpers"
import { emit } from "@/shared/events"
import { pushHistory } from "../helpers/push-history.helpers"
import type { CatalogPart } from "../types/slice.types"

/**
 * One edit applied to many photos as one undoable batch (`undoLastBatch` puts them back), for the MCP bridge.
 * @param set - Zustand (immer) state setter.
 * @param get - Reads the current store state.
 * @returns The `editBatch` action.
 */
export const createEditBatchPart: CatalogPart<"editBatch"> = (set, get) => ({
  editBatch: (ids, label, build) => {
    const targets = get().catalog.images.filter(i => ids.includes(i.id))
    if (targets.length === 0) return 0
    const now = new Date().toISOString()
    set(s => {
      s.catalog.lastBatch = { label, before: targets }
      s.catalog.lastRemoval = null // one Undo level: the most recent action wins
    })
    set(s => {
      for (const img of s.catalog.images) {
        if (!ids.includes(img.id)) continue
        const next = build(img)
        img.editSettings = deepClone(next.settings)
        if (next.masks) img.masks = deepClone(next.masks)
        img.processed = true
        img.editedAt = now
        pushHistory(img, label)
      }
    })
    emit("images-changed", { ids: targets.map(i => i.id) })
    return targets.length
  }
})
