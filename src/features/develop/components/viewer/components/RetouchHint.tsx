import { useT } from "@/shared/i18n"
import { useEditorStore } from "../../../stores/editor.store"
import { HEALING_TOOLS } from "@/features/develop/components/viewer/constants/retouch-hint.constants"

/**
 * Mobile only: a pill on the photo saying what to tap while a Healing tool is armed and nothing has been placed yet.
 * Rendered outside the viewer, which slides up while a panel is open. It disappears with the first spot, so it teaches once without a caption in the panel.
 */
export function RetouchHint(): React.JSX.Element | null {
  const t = useT()
  const tool = useEditorStore(s => s.activeTool)
  const hasSpots = useEditorStore(s => s.editSettings.retouch.length > 0)
  if (hasSpots || !HEALING_TOOLS.includes(tool)) return null
  return (
    <output className="animate-fade-in pointer-events-none fixed inset-x-0 top-[calc(7rem+env(safe-area-inset-top))] z-(--z-sheet) flex justify-center md:hidden">
      <span className="max-w-[calc(100%-2rem)] truncate rounded-full bg-panel px-3 py-1.5 text-xs font-medium text-foreground shadow-sm">
        {tool === "redeye" ? t("develop.retouch-panel.hint-redeye") : t("develop.retouch-panel.hint-spot")}
      </span>
    </output>
  )
}
