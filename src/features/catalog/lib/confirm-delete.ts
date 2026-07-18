/**
 * Confirm-then-erase wrapper around `deleteImagesFromDisk` (PRD FR-META-003),
 * shared by the grid context menu and the sidebar's "Delete Rejected" action so
 * both ask the same unambiguous question and report results the same way.
 */
import { toast } from "@shared/ui"
import { deleteImagesFromDisk } from "../api/delete-images"

/** Runs the deletion after an explicit confirmation. Returns photos erased. */
export async function confirmDeleteFromDisk(ids: string[], subject: string): Promise<number> {
  if (ids.length === 0) return 0

  const confirmed = window.confirm(
    `Permanently delete ${subject} from disk?\n\n` +
      "The original file is erased from your drive along with its LUMEN " +
      "sidecars. This cannot be undone."
  )
  if (!confirmed) return 0

  try {
    const result = await deleteImagesFromDisk(ids)
    if (result.deleted > 0) {
      toast({
        type: "success",
        title: `Deleted ${result.deleted} photo${result.deleted === 1 ? "" : "s"} from disk`,
        description:
          result.failed.length > 0
            ? `${result.failed.length} could not be deleted and stayed in the catalog.`
            : undefined
      })
    } else if (result.failed.length > 0) {
      toast({
        type: "error",
        title: "Nothing was deleted",
        description: result.failed[0].reason
      })
    }
    return result.deleted
  } catch (err) {
    toast({
      type: "error",
      title: "Delete failed",
      description: (err as Error).message
    })
    return 0
  }
}
