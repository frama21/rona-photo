import type { ToolType, EditorState } from "@/features/develop/types/editor.types"
import { SPOT_TOOLS } from "@/features/develop/components/edit-panel/constants/mobile-retouch-panel.constants"
import { useEditorStore } from "@/features/develop/stores/editor.store"

/**
 * Whether a tool is one of the Healing tools.
 * @param tool - The active tool.
 * @returns True for Heal, Clone or Red Eye.
 */
export const isSpotTool = (tool: ToolType): boolean => SPOT_TOOLS.some(s => s.tool === tool)

/**
 * Sets the list of retouch spots as one undo step.
 * @param next - The spots to keep.
 * @param label - The history label.
 */
export function commitSpots(next: EditorState["editSettings"]["retouch"], label: string) {
  const editor = useEditorStore.getState()
  editor.setAdjustment("retouch", next)
  editor.commitHistory(label)
}
