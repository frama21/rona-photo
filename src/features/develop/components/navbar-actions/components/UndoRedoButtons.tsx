import { useShortcutKey } from "@/shared/components/shortcut-key"
import { Redo2, Undo2 } from "lucide-react"
import { useAppStore } from "@/app/stores"
import { Button, IconTooltip } from "@/shared/components/ui"
import { useT } from "@/shared/i18n"
import { useEditorStore } from "../../../stores/editor.store"

/** Undo and Redo for the photo being edited: in the desktop top bar and in the phone edit sheet's head. */
export function UndoRedoButtons() {
  const t = useT()
  const undoKey = useShortcutKey("undo")
  const redoKey = useShortcutKey("redo")

  const editingId = useEditorStore(s => s.editingImageId)
  const canUndo = useAppStore(s => (s.catalog.images.find(i => i.id === editingId)?.historyIndex ?? -1) >= 0)
  const canRedo = useAppStore(s => {
    const img = s.catalog.images.find(i => i.id === editingId)
    return !!img && img.historyIndex < img.history.length - 1
  })
  const { undo, redo } = useEditorStore.getState()
  return (
    <>
      <IconTooltip label={t("common.undo")} kbd={undoKey}>
        <Button
          variant="text"
          size="small"
          className="pointer-coarse:size-11"
          label={t("common.undo")}
          disabled={!canUndo}
          onClick={undo}
          icon={<Undo2 />}
        />
      </IconTooltip>
      <IconTooltip label={t("common.redo")} kbd={redoKey}>
        <Button
          variant="text"
          size="small"
          className="pointer-coarse:size-11"
          label={t("common.redo")}
          disabled={!canRedo}
          onClick={redo}
          icon={<Redo2 />}
        />
      </IconTooltip>
    </>
  )
}
