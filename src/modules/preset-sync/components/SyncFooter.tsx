import { useAppStore } from "@/app/stores"
import { Button, DialogFooter } from "@/shared/components/ui"
import { toastBatchWithUndo } from "@/shared/services/catalog"
import { useT } from "@/shared/i18n"
import { useSyncSource } from "../hooks/use-sync-source.hook"
import { usePresetSyncStore } from "../stores/preset-sync.store"

/** Cancel and Sync: copies the ticked panels from the active photo to the other selected photos. */
export function SyncFooter() {
  const t = useT()
  const { activeImageId, source, targetIds } = useSyncSource()
  const checked = usePresetSyncStore(s => s.checked)
  const setOpen = useAppStore(s => s.ui.setPresetSyncOpen)

  /** Copies the ticked panels from the active photo to the other selected photos. */
  const handleApply = () => {
    if (!activeImageId || targetIds.length === 0 || checked.length === 0) return
    useAppStore.getState().catalog.syncSettings(activeImageId, targetIds, checked)
    toastBatchWithUndo(
      t("presets.sync-settings-dialog.settings-synchronized"),
      t("presets.sync-settings-dialog.panels-applied", { panels: checked.length, photos: targetIds.length })
    )
    setOpen(false)
  }

  return (
    <DialogFooter>
      <Button variant="text" size="regular" onClick={() => setOpen(false)}>
        {t("common.cancel")}
      </Button>
      <Button
        variant="flat"
        color="accent"
        size="regular"
        onClick={handleApply}
        disabled={!source || targetIds.length === 0 || checked.length === 0}
      >
        {targetIds.length > 0
          ? t("presets.sync-settings-dialog.sync-count", { count: targetIds.length })
          : t("presets.sync-settings-dialog.sync")}
      </Button>
    </DialogFooter>
  )
}
