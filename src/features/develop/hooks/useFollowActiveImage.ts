import { useEffect, useRef } from "react"
import { useAppStore } from "@/app/stores"
import { useEditorStore } from "../stores/editor.store"

/**
 * Keeps the editor on the catalog's active photo (ADR-0021: other screens open a photo by making it active).
 * On mount it always (re)opens it, which resets zoom and tools like entering Develop always did; afterwards it
 * opens the active photo whenever it differs from the one being edited, or when the edited one was removed.
 */
export function useFollowActiveImage(): void {
  const activeId = useAppStore(s => s.catalog.activeImageId ?? s.catalog.images[0]?.id ?? null)
  const editingId = useEditorStore(s => s.editingImageId)
  const mounted = useRef(false)
  useEffect(() => {
    const first = !mounted.current
    mounted.current = true
    if (activeId && (first || activeId !== editingId)) useEditorStore.getState().openInEditor(activeId)
  }, [activeId, editingId])
}
