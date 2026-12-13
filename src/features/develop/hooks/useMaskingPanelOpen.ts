import { useAppStore } from "@/app/stores"
import { isMaskingPanelOpen } from "../helpers/masking-panel.helpers"
import { useDevelopUiStore } from "../stores/develop-ui.store"

/**
 * Whether the Masking panel is open, desktop section or mobile sheet (re-renders when either changes).
 * @returns True when it is open.
 */
export function useMaskingPanelOpen(): boolean {
  const openPanels = useAppStore(s => s.ui.openPanels)
  const sheet = useDevelopUiStore(s => s.mobileBottomSheet)
  return isMaskingPanelOpen(openPanels, sheet)
}
