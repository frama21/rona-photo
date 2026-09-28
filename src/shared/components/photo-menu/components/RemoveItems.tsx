import { useAppStore } from "@/app/stores"
import { useT } from "@/shared/i18n"
import { confirmDeleteFromDisk } from "@/shared/services/catalog"
import { confirmDialog, ContextMenuItem } from "@/shared/components/ui"
import type { RemoveItemsProps } from "../types/photo-menu-items.types"

/** "Remove from catalog" and "Delete from disk", both confirmed first. */
export function RemoveItems({ image, targetIds }: Readonly<RemoveItemsProps>) {
  const t = useT()
  return (
    <>
      <ContextMenuItem
        className="text-status-error"
        onSelect={() => {
          const ids = targetIds()
          void confirmDialog({
            title:
              ids.length > 1
                ? t("metadata.photo-menu-items.confirm-remove-many", { count: ids.length })
                : t("metadata.photo-menu-items.confirm-remove-one", { name: image.fileName }),
            destructive: true
          }).then(ok => ok && useAppStore.getState().catalog.removeImages(ids))
        }}
      >
        {t("metadata.photo-menu-items.remove-from-catalog")}
      </ContextMenuItem>
      <ContextMenuItem
        className="text-status-error"
        onSelect={() => {
          const ids = targetIds()
          void confirmDeleteFromDisk(
            ids,
            ids.length > 1
              ? t("metadata.photo-menu-items.subject-many", { count: ids.length })
              : t("metadata.photo-menu-items.subject-one", { name: image.fileName })
          )
        }}
      >
        {t("metadata.photo-menu-items.delete-from-disk")}
      </ContextMenuItem>
    </>
  )
}
