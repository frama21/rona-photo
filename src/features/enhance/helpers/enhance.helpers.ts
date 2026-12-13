import { useAppStore } from "@/app/stores"

/**
 * The dialog's open change: it only ever closes itself (opening goes through `ui.openModal`).
 * @param next - Whether the dialog is open.
 */
export function onEnhanceOpenChange(next: boolean): void {
  if (!next) useAppStore.getState().ui.closeEnhanceDialog()
}
