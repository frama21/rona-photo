import { useEditorStore } from "@/features/develop/stores/editor.store"

/**
 * Returns the id of the active mask of `kind`, creating one if needed.
 * @param kind - The mask kind.
 * @returns The mask id, or null without a photo.
 */
export function ensureMask(kind: "brush" | "linear" | "radial"): string | null {
  const editor = useEditorStore.getState()
  const active = editor.masks.find(m => m.id === editor.activeMaskId)
  if (active?.kind === kind) return active.id
  editor.addMask(kind)
  const after = useEditorStore.getState()
  const created = after.masks.find(m => m.id === after.activeMaskId)
  return created?.kind === kind ? created.id : null
}
