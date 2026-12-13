import { DialogDescription, DialogHeader, DialogTitle } from "@/shared/components/ui"
import { useT } from "@/shared/i18n"

/** The Settings dialog's title (its description is for screen readers only). */
export function SettingsHeader() {
  const t = useT()
  return (
    <DialogHeader className="px-6 pt-6 pb-3">
      <DialogTitle>{t("common.settings")}</DialogTitle>
      <DialogDescription className="sr-only">
        {t("settings.settings-dialog.application-settings-and-preferences")}
      </DialogDescription>
    </DialogHeader>
  )
}
