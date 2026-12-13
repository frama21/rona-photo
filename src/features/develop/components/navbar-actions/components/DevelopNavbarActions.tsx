import { Info, SplitSquareHorizontal } from "lucide-react"
import { useShortcutKey } from "@/shared/components/shortcut-key"
import { Button, IconTooltip, Toggle } from "@/shared/components/ui"
import { useT } from "@/shared/i18n"
import { useEditorStore } from "../../../stores/editor.store"
import { useDevelopUiStore } from "../../../stores/develop-ui.store"
import { UndoRedoButtons } from "./UndoRedoButtons"

/** Develop's top bar actions (the shell renders them through the route's `navbarActions` slot): undo, redo, before/after (desktop) and the phone photo-info button. The canvas toolbar and the phone edit sheet repeat some of them. */
export function DevelopNavbarActions() {
  const t = useT()
  const beforeAfterKey = useShortcutKey("beforeAfter")
  const beforeAfter = useEditorStore(s => s.beforeAfter)
  const setBeforeAfter = useEditorStore(s => s.setBeforeAfter)
  return (
    <>
      <UndoRedoButtons />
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
          className="pointer-coarse:size-11 md:hidden"
          onClick={() => useDevelopUiStore.getState().setMobilePhotoInfoOpen(true)}
          icon={<Info aria-hidden="true" />}
        />
      </IconTooltip>
    </>
  )
}
