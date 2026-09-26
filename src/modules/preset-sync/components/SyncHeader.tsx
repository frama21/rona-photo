import { DialogDescription, DialogHeader, DialogTitle } from "@/shared/components/ui"
import { useT } from "@/shared/i18n"

/** The Sync dialog's title and description. */
export function SyncHeader() {
  const t = useT()
  return (
    <DialogHeader>
      <DialogTitle className="text-sm">{t("presets.sync-settings-dialog.sync-settings")}</DialogTitle>
      <DialogDescription className="text-xs">
        {t("presets.sync-settings-dialog.copy-develop-settings-from")}
      </DialogDescription>
    </DialogHeader>
  )
}
