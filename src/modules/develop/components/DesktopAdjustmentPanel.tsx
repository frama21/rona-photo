import { useEffect } from "react"
import { useAppStore } from "@/app/stores"
import { cn } from "@/shared/helpers/cn.helper"
import { AdjustmentPanel } from "./edit-panel"

/**
 * The right panel on desktop (design guide, AppShell). From 1080 px it sits beside the canvas (when the panel is open);
 * between 1024 and 1079 px it is hidden and floats over the canvas from the right while the canvas toolbar's toggle is
 * on (no scrim; the same button or Escape closes it). `flex` (not `block`) so the aside stretches to the row height; as
 * a block child it sized to content and its flex-1 scroll area could never overflow.
 */
export function DesktopAdjustmentPanel() {
  const panelOpen = useAppStore(s => s.ui.panelOpen)
  const floating = useAppStore(s => s.ui.rightPanelFloating)

  useEffect(() => {
    if (!floating) return
    /**
     * Escape closes the floating panel unless something inside already used the key.
     * @param e - The key event.
     */
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !e.defaultPrevented) useAppStore.getState().ui.setRightPanelFloating(false)
    }
    document.addEventListener("keydown", onKey)
    return () => document.removeEventListener("keydown", onKey)
  }, [floating])

  return (
    <div
      className={cn(
        "animate-panel-in hidden min-h-0 shrink-0 [--panel-shift:8px] md:absolute md:inset-y-0 md:right-0 md:z-(--z-panel) md:shadow-e2 wide:static wide:z-auto wide:shadow-none",
        floating ? "md:flex" : "md:hidden",
        panelOpen ? "wide:flex" : "wide:hidden"
      )}
    >
      <AdjustmentPanel />
    </div>
  )
}
