import { useAppStore } from "@/app/stores"
import { useEditorStore } from "../stores/editor.store"

/**
 * Pixel size of the photo being cropped, after any quarter-turn (the crop rect is normalised to this frame).
 * Selects primitives only: the record is replaced on every edit.
 * @returns Width and height in pixels.
 */
export function useCropSource(): { width: number; height: number } {
  const editingId = useEditorStore(s => s.editingImageId)
  const rotate90 = useEditorStore(s => s.editSettings.geometry.rotate90)
  /**
   * The photo being cropped.
   * @param s - The app store state.
   * @returns Its record, or undefined.
   */
  const find = (s: ReturnType<typeof useAppStore.getState>) => {
    const id = editingId ?? s.catalog.activeImageId
    return id ? s.catalog.images.find(i => i.id === id) : undefined
  }
  const iw = useAppStore(s => find(s)?.dimensions.width ?? 0)
  const ih = useAppStore(s => find(s)?.dimensions.height ?? 0)
  if (iw === 0 || ih === 0) return { width: 3000, height: 2000 }
  return rotate90 === 90 || rotate90 === 270 ? { width: ih, height: iw } : { width: iw, height: ih }
}
