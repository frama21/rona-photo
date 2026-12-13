import { useEditorStore } from "@/features/develop/stores/editor.store"
import { clamp } from "@/core/helpers/index"
import { MIN_ZOOM, MAX_ZOOM } from "@/app/config/app.config"

/**
 * Zooms to a level (0 = fit), keeping the view centred.
 * @param zoom - The zoom factor, or 0 for fit.
 */
export function zoomTo(zoom: number): void {
  const editor = useEditorStore.getState()
  if (zoom === 0) {
    editor.setZoom(0)
    editor.setPan({ x: 0, y: 0 })
  } else {
    editor.setZoom(clamp(zoom, MIN_ZOOM, MAX_ZOOM))
  }
}
