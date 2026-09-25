const HEALING_TOOLS: ToolType[] = ["heal", "clone", "redeye"]
import { useT } from "@/shared/i18n"
import { useEditorStore } from "../../../stores/editor.store"
import type { ToolType } from "../../../types/editor.types"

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
    <div
      role="status"
      className="animate-fade-in pointer-events-none fixed inset-x-0 top-[calc(4rem+env(safe-area-inset-top))] z-30 flex justify-center md:hidden"
    >
      <span className="rounded-full bg-panel/80 px-3 py-1.5 text-xs font-medium text-foreground shadow-sm backdrop-blur">
        {tool === "redeye" ? t("develop.retouch-panel.hint-redeye") : t("develop.retouch-panel.hint-spot")}
      </span>
    </div>
  )
}
