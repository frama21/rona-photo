import { useAppStore } from "@/app/stores"
import { AdjustmentPanel } from "./edit-panel"

/**
 * The right panel on desktop. md:flex (not md:block) so the aside stretches to the row height; as a block child it
 * sized to content and its flex-1 scroll area could never overflow. Width/border/background live on the aside itself.
 */
export function DesktopAdjustmentPanel() {
  const panelOpen = useAppStore(s => s.ui.panelOpen)
  if (!panelOpen) return null
  return (
    <div className="animate-panel-in hidden min-h-0 shrink-0 [--panel-shift:12px] md:flex">
      <AdjustmentPanel />
    </div>
  )
}
