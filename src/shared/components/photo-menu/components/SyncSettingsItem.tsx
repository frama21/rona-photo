import { useAppStore } from "@/app/stores"
import { useT } from "@/shared/i18n"
import { ContextMenuItem } from "@/shared/components/ui"
import { toastBatchWithUndo } from "@/shared/services/catalog"

/** "Sync settings from active" (only with a multi-photo selection). */
export function SyncSettingsItem() {
  const t = useT()

  const activeImageId = useAppStore(s => s.catalog.activeImageId)
  const selectedCount = useAppStore(s => s.catalog.selectedImageIds.length)
  if (!activeImageId || selectedCount <= 1) return null
  return (
    <ContextMenuItem
      onSelect={() => {
        const catalog = useAppStore.getState().catalog
        const source = catalog.images.find(i => i.id === catalog.activeImageId)
        if (!source) return
        catalog.syncSettings(source.id, catalog.selectedImageIds)
        toastBatchWithUndo(
          t("catalog.batch-undo.synced", { count: catalog.selectedImageIds.length - 1, name: source.fileName })
        )
      }}
    >
      {t("metadata.photo-menu-items.sync-settings-from-active")}
    </ContextMenuItem>
  )
}
