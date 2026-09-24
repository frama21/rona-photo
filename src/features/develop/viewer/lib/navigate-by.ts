import { useAppStore } from "@/shared/store"
import { visibleImages } from "@/features/catalog"

/**
 * Opens the previous/next image in the current filtered+sorted order.
 * @param delta - -1 for previous, 1 for next.
 */
export function navigateBy(delta: number): void {
  const st = useAppStore.getState()
  const list = visibleImages(
    st.catalog.images,
    st.catalog.filter,
    st.catalog.sort,
    st.catalog.collections,
    st.catalog.smartCollections
  )
  const idx = list.findIndex(i => i.id === st.editor.editingImageId)
  if (idx < 0) return
  const next = list[idx + delta]
  if (next) st.editor.openInEditor(next.id)
}
