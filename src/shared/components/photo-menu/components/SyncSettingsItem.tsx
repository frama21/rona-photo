import { useAppStore } from "@/app/stores"
import { useT } from "@/shared/i18n"
import { ContextMenuItem } from "@/shared/components/ui"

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
        if (catalog.activeImageId) {
          catalog.syncSettings(catalog.activeImageId, catalog.selectedImageIds)
        }
      }}
    >
      {t("metadata.photo-menu-items.sync-settings-from-active")}
    </ContextMenuItem>
  )
}
