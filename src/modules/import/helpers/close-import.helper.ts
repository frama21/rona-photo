import { useAppStore } from "@/app/stores"
import { useImportStore } from "../stores/import.store"

/**
 * Opens or closes the Import dialog; closing clears the staged files.
 * @param next - Whether the dialog is open.
 */
export function setImportOpen(next: boolean): void {
  useAppStore.getState().ui.setImportDialogOpen(next)
  if (!next) {
    useImportStore.getState().clearFiles()
    useImportStore.getState().setDragOver(false)
  }
}
