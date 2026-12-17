/** Asked before the open project is closed or another one opens: an import still running would be stopped by it. */
import { useAppStore } from "@/app/stores"
import { confirmDialog } from "@/shared/components/ui"
import { t } from "@/shared/i18n"
import { isImporting, stopImport } from "./import-images.service"

/**
 * Makes sure the open project can be left.
 * @returns `free`: nothing was in the way; `stopped`: the user agreed and the import is stopped; `stay`: do not leave.
 */
export async function leaveProject(): Promise<"free" | "stopped" | "stay"> {
  if (!isImporting()) return "free"
  const ok = await confirmDialog({
    title: t("catalog.leave-import.title"),
    description: t("catalog.leave-import.note", { name: useAppStore.getState().catalog.projectName }),
    confirmLabel: t("catalog.leave-import.confirm"),
    destructive: true
  })
  if (!ok) return "stay"
  stopImport()
  return "stopped"
}
