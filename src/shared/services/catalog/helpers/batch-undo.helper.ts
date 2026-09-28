/**
 * Undo for batch edits in Library (Sync Settings, Paste, Match Exposure): a toast with an Undo button right after
 * the batch, and Ctrl/Cmd+Z in Library (use-global-shortcuts) — both restore every target's settings and history.
 */
import { toast } from "@/shared/components/ui"
import { useAppStore } from "@/app/stores"
import { t } from "@/shared/i18n"

/**
 * Undoes the last batch edit and says so.
 * @returns True when there was one to undo.
 */
export function undoLastBatch(): boolean {
  const label = useAppStore.getState().catalog.lastBatch?.label
  const count = useAppStore.getState().catalog.undoLastBatch()
  if (count === 0) return false
  toast({ type: "info", title: t("catalog.batch-undo.undone", { count }), description: label })
  return true
}

/**
 * The success toast after a batch edit, with an Undo button.
 * @param title - The toast title.
 * @param description - Optional detail.
 */
export function toastBatchWithUndo(title: string, description?: string): void {
  toast({
    type: "success",
    title,
    description,
    action: {
      label: t("common.undo"),
      onClick: () => {
        undoLastBatch()
      }
    }
  })
}
