import { useAppStore } from "@/shared/store"

/**
 * Pixel size of the photo being cropped, after any quarter-turn (the crop rect is normalised to this frame).
 * @returns Width and height in pixels.
 */
export function useCropSource(): { width: number; height: number } {
  const width = useAppStore(s => sourceOf(s).width)
  const height = useAppStore(s => sourceOf(s).height)
  return { width, height }
}

/**
 * The edited photo's size after quarter turns (3000×2000 while unknown).
 * @param s - The store state.
 * @returns Width and height in pixels.
 */
function sourceOf(s: ReturnType<typeof useAppStore.getState>): { width: number; height: number } {
  const id = s.editor.editingImageId ?? s.catalog.activeImageId
  const img = id ? s.catalog.images.find(i => i.id === id) : undefined
  if (!img || img.dimensions.height === 0 || img.dimensions.width === 0) return { width: 3000, height: 2000 }
  const turned = s.editor.editSettings.geometry.rotate90 === 90 || s.editor.editSettings.geometry.rotate90 === 270
  return turned
    ? { width: img.dimensions.height, height: img.dimensions.width }
    : { width: img.dimensions.width, height: img.dimensions.height }
}
