/** The mask part of the editing session: the photo's masks and the one selected. */
import { createMask } from "@/core/entities/masks"
import { addMask as withMask, patchMask, removeMask, setMaskValue } from "@/core/edit"
import { MAX_MASKS_PER_IMAGE } from "@/app/config"
import { uuid } from "@/shared/helpers"
import type { EditorMaskSlice, EditorSlice } from "../types"

/**
 * Builds the mask state and actions of the editor store.
 * @param writeBack - Mirrors the working settings and masks into the catalog record.
 * @returns The slice creator.
 */
export const createMaskSlice =
  (writeBack: () => void): EditorSlice<EditorMaskSlice> =>
  (set, get) => ({
    masks: [],
    activeMaskId: null,

    addMask: kind => {
      const mask = createMask(kind, get().masks, uuid())
      const masks = withMask(get().masks, mask, MAX_MASKS_PER_IMAGE)
      if (!masks) return
      set(s => {
        s.masks = masks
        s.activeMaskId = mask.id
        s.activeTool = kind
        s.renderVersion++
      })
      writeBack()
      get().commitHistory(`Added ${kind} mask`)
    },

    addMaskObject: mask => {
      const masks = withMask(get().masks, mask, MAX_MASKS_PER_IMAGE)
      if (!masks) return
      set(s => {
        s.masks = masks
        s.activeMaskId = mask.id
        s.renderVersion++
      })
      writeBack()
      get().commitHistory(`Added ${mask.name}`)
    },

    updateMask: (id, updates) => {
      const masks = patchMask(get().masks, id, updates)
      if (!masks) return
      set(s => {
        s.masks = masks
        s.renderVersion++
      })
      writeBack()
    },

    deleteMask: id => {
      set(s => {
        s.masks = removeMask(get().masks, id)
        if (s.activeMaskId === id) s.activeMaskId = null
        s.renderVersion++
      })
      writeBack()
      get().commitHistory("Deleted mask")
    },

    setActiveMask: id =>
      set(s => {
        s.activeMaskId = id
      }),

    setMaskAdjustment: (maskId, param, value) => {
      const masks = setMaskValue(get().masks, maskId, param, value)
      if (!masks) return
      set(s => {
        s.masks = masks
        s.renderVersion++
      })
      writeBack()
    },

    clearMasks: () => {
      set(s => {
        s.masks = []
        s.activeMaskId = null
        s.renderVersion++
      })
      writeBack()
      get().commitHistory("Cleared all masks")
    }
  })
