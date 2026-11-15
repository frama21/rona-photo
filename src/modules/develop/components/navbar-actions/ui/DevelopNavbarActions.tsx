import { useShortcutKey } from "@/shared/components/shortcut-key"
import { Info, Redo2, SplitSquareHorizontal, Undo2 } from "lucide-react"
import { useAppStore } from "@/app/stores"
import { Button, IconTooltip, Toggle } from "@/shared/components/ui"
import { useT } from "@/shared/i18n"
import { useEditorStore } from "../../../stores/editor.store"
import { useDevelopUiStore } from "../../../stores/develop-ui.store"

/** Develop's navbar actions (the shell renders them through the route's `navbarActions` slot): undo, redo, before/after, and the phone photo-info button. */
export function DevelopNavbarActions() {
  const t = useT()
  const undoKey = useShortcutKey("undo")
  const redoKey = useShortcutKey("redo")
  const beforeAfterKey = useShortcutKey("beforeAfter")

  const editingId = useEditorStore(s => s.editingImageId)
  const canUndo = useAppStore(s => (s.catalog.images.find(i => i.id === editingId)?.historyIndex ?? -1) >= 0)
  const canRedo = useAppStore(s => {
    const img = s.catalog.images.find(i => i.id === editingId)
    return !!img && img.historyIndex < img.history.length - 1
  })
  const beforeAfter = useEditorStore(s => s.beforeAfter)
  const { undo, redo, setBeforeAfter } = useEditorStore.getState()
  return (
    <>
      <IconTooltip label={t("common.undo")} kbd={undoKey}>
        <Button
          variant="text"
          size="small"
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
          label={t("common.redo")}
          disabled={!canRedo}
          onClick={redo}
          icon={<Redo2 />}
        />
      </IconTooltip>
      {/* Mobile has no separate toggle: holding the canvas already previews the original (UID §8.2). */}
      <IconTooltip label={t("shell.top-navbar.before-after-2")} kbd={beforeAfterKey}>
        <Toggle
          aria-label={t("shell.top-navbar.before-after")}
          pressed={beforeAfter}
          onPressedChange={setBeforeAfter}
          className="hidden size-8 p-0 md:inline-flex"
        >
          <SplitSquareHorizontal aria-hidden="true" />
        </Toggle>
      </IconTooltip>
      <IconTooltip label={t("common.info")}>
        <Button
          variant="text"
          size="small"
          label={t("common.info")}
          className="md:hidden"
          onClick={() => useDevelopUiStore.getState().setMobilePhotoInfoOpen(true)}
          icon={<Info />}
        />
      </IconTooltip>
    </>
  )
}
