/**
 * Confirm-then-erase wrapper around `deleteImagesFromDisk` (PRD FR-META-003),
 * shared by the grid context menu and the sidebar's "Delete Rejected" action so
 * both ask the same unambiguous question and report results the same way.
 */
import { confirmDialog, toast } from "@/shared/components/ui"
import { deleteImagesFromDisk } from "../services/delete-images.service"
import { t } from "@/shared/i18n"
import { errorMessage } from "@/core/helpers/error-message.helpers"

/**
 * Runs the deletion after an explicit confirmation. Returns photos erased.
 * @param ids - The photos to delete.
 * @param subject - How the confirmation names them.
 * @returns The number of photos erased.
 */
export async function confirmDeleteFromDisk(ids: string[], subject: string): Promise<number> {
  if (ids.length === 0) return 0

  const confirmed = await confirmDialog({
    title: t("catalog.confirm-delete.confirm", { subject }),
    description: t("catalog.confirm-delete.description"),
    destructive: true
  })
  if (!confirmed) return 0

  try {
    const result = await deleteImagesFromDisk(ids)
    if (result.deleted > 0) {
      toast({
        type: "success",
        title: t("catalog.confirm-delete.deleted-from-disk", { count: result.deleted }),
        description:
          result.failed.length > 0
            ? t("catalog.confirm-delete.some-failed", { count: result.failed.length })
            : undefined
      })
    } else if (result.failed.length > 0) {
      toast({
        type: "error",
        title: t("catalog.confirm-delete.nothing-was-deleted"),
        description: result.failed[0].reason
      })
    }
    return result.deleted
  } catch (err) {
    toast({
      type: "error",
      title: t("catalog.confirm-delete.delete-failed"),
      description: errorMessage(err)
    })
    return 0
  }
}
