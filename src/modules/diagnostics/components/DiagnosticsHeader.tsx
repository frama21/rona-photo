import { DialogDescription, DialogHeader, DialogTitle } from "@/shared/components/ui"
import { useT } from "@/shared/i18n"

/** The Diagnostics dialog's title and description. */
export function DiagnosticsHeader() {
  const t = useT()
  return (
    <DialogHeader>
      <DialogTitle>{t("diagnostics.dialog.title")}</DialogTitle>
      <DialogDescription>{t("diagnostics.dialog.description")}</DialogDescription>
    </DialogHeader>
  )
}
