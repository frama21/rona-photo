import { useEditorStore } from "@/features/develop/stores/editor.store"
import { lutHashOf } from "@/shared/services/catalog"

/**
 * Applies a LUT (or none) as one undo step.
 * @param fileName - The LUT to apply, or null to remove it.
 */
export function applyLut(fileName: string | null): void {
  const editor = useEditorStore.getState()
  editor.setAdjustment("lut.fileName", fileName)
  editor.setAdjustment("lut.hash", fileName ? lutHashOf(fileName) : undefined)
  editor.setAdjustment("lut.enabled", fileName !== null)
  editor.commitHistory(fileName ? `LUT ${fileName}` : "Removed LUT")
}
