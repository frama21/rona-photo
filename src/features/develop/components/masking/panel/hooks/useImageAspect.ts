import { useEditorStore } from "@/features/develop/stores/editor.store"
import { useAppStore } from "@/app/stores/index"

/**
 * Width / height of the photo being edited (the gradient's x and y are normalised, so they differ in length).
 * @returns The aspect ratio, 1 when unknown.
 */
export function useImageAspect(): number {
  const editingId = useEditorStore(s => s.editingImageId)
  const rotate90 = useEditorStore(s => s.editSettings.geometry.rotate90)
  return useAppStore(s => {
    const id = editingId ?? s.catalog.activeImageId
    const img = id ? s.catalog.images.find(i => i.id === id) : undefined
    if (!img || img.dimensions.width === 0 || img.dimensions.height === 0) return 1.5
    const turned = rotate90 % 180 !== 0
    return turned ? img.dimensions.height / img.dimensions.width : img.dimensions.width / img.dimensions.height
  })
}
