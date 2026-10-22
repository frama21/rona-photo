/**
 * Undo for batch edits in Library (Sync Settings, Paste, Match Exposure): a toast with an Undo button right after
 * the batch, and Ctrl/Cmd+Z in Library (use-global-shortcuts) — both restore every target's settings and history.
 */
import { toast } from "@/shared/components/ui"
import { useAppStore } from "@/app/stores"
import { t } from "@/shared/i18n"
import { REMOVE_UNDO_MS } from "../constants/batch-undo.constant"

/**
 * Brings back the photos the last "Remove from catalog" dropped and says so.
 * @returns True when there was something to bring back.
 */
export function undoLastRemoval(): boolean {
  const count = useAppStore.getState().catalog.restoreRemoved()
  if (count === 0) return false
  toast({ type: "info", title: t("catalog.remove-undo.restored", { count }) })
  return true
}

/**
 * Removes photos from the catalog (their files stay) and offers Undo, in a toast and as Ctrl/Cmd+Z in Library.
 * Never use this for deleting from disk, which cannot be undone.
 * @param ids - The photos to remove.
 */
export function removeWithUndo(ids: string[]): void {
  if (ids.length === 0) return
  useAppStore.getState().catalog.removeImages(ids, { undoable: true })
  toast({
    type: "success",
    title: t("catalog.remove-undo.removed", { count: ids.length }),
    duration: REMOVE_UNDO_MS,
    action: {
      label: t("common.undo"),
      onClick: () => {
        undoLastRemoval()
      }
    }
  })
}

/**
 * Library's Ctrl/Cmd+Z: undoes whichever of the last removal or the last batch edit came last (a new one of either
 * clears the other, so at most one exists).
 * @returns True when something was undone.
 */
export function undoLibraryAction(): boolean {
  return useAppStore.getState().catalog.lastRemoval ? undoLastRemoval() : undoLastBatch()
}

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
