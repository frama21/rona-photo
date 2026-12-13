import { useEffect } from "react"
import { MAX_ZOOM, MIN_ZOOM } from "@/app/config/app.config"
import { on } from "@/shared/events"
import { useEditorStore } from "../stores/editor.store"

/** Handles the editor shortcuts the global keydown hands over (`shortcut` event) while Develop is mounted. */
export function useDevelopShortcuts(): void {
  useEffect(
    () =>
      on("shortcut", ({ action }) => {
        const e = useEditorStore.getState()
        switch (action) {
          case "beforeAfter":
            e.setBeforeAfter(!e.beforeAfter)
            break
          case "undo":
            e.undo()
            break
          case "redo":
            e.redo()
            break
          case "zoomIn":
            e.setZoom(Math.min(MAX_ZOOM, e.zoom === 0 ? 1.25 : e.zoom * 1.25))
            break
          case "zoomOut":
            e.setZoom(Math.max(MIN_ZOOM, e.zoom === 0 ? 1 / 1.25 : e.zoom / 1.25))
            break
          case "zoomFit":
            e.setZoom(0)
            break
          case "cropTool":
            e.setActiveTool("crop")
            break
          case "spotTool":
            e.setActiveTool("heal")
            break
          case "redEyeTool":
            e.setActiveTool("redeye")
            break
          case "brushTool":
            e.setActiveTool("brush")
            break
          case "linearTool":
            e.setActiveTool("linear")
            break
          case "radialTool":
            e.setActiveTool("radial")
            break
        }
        return true
      }),
    []
  )
}
