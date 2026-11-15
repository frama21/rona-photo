import { useAppStore } from "@/app/stores"
import { useShortcutsHelpStore } from "@/shared/components/shortcuts-panel/stores/shortcuts-help.store"

/**
 * Opens or closes the dialog; closing stops any rebinding in progress.
 * @param open - Whether the dialog is open.
 */
export function onShortcutsHelpOpenChange(open: boolean): void {
  if (!open) useShortcutsHelpStore.getState().setCapturing(null)
  useAppStore.getState().ui.setShortcutsHelpOpen(open)
}
