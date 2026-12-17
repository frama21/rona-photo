import { useEffect } from "react"
import { useAppStore } from "@/app/stores"
import { deepClone } from "@/shared/helpers"
import { on } from "@/shared/events"
import { useEditorStore } from "../stores"

/**
 * Keeps the editor in step with catalog changes made while Develop is open (sync, paste, enhance, delete).
 * Outside Develop nothing needs to listen: entering it reopens the active photo from its record.
 */
export function useEditorEvents(): void {
  useEffect(() => {
    const offChanged = on("images-changed", ({ ids }) => {
      const id = useEditorStore.getState().editingImageId
      if (!id || !ids.includes(id)) return
      const img = useAppStore.getState().catalog.images.find(i => i.id === id)
      if (!img) return
      useEditorStore.setState(s => {
        s.editSettings = deepClone(img.editSettings)
        s.masks = deepClone(img.masks)
        if (!s.masks.some(m => m.id === s.activeMaskId)) s.activeMaskId = null
        s.renderVersion++
      })
    })
    const offReplaced = on("image-replaced", ({ id }) => {
      if (useEditorStore.getState().editingImageId === id) useEditorStore.getState().openInEditor(id)
    })
    const offRemoved = on("images-removed", ({ ids, all }) => {
      const id = useEditorStore.getState().editingImageId
      if (id && (all || ids.includes(id))) useEditorStore.setState({ editingImageId: null })
    })
    const offAdjusting = on("adjusting", () => {
      const { interactions, leftDrag } = useEditorStore.getState()
      return interactions > 0 || leftDrag !== null
    })
    return () => {
      offAdjusting()
      offChanged()
      offReplaced()
      offRemoved()
    }
  }, [])
}
