import { DialogDescription, DialogHeader, DialogTitle } from "@/shared/components/ui"
import { useT } from "@/shared/i18n"

/** The Import dialog's title and description. */
export function ImportHeader() {
  const t = useT()
  return (
    <DialogHeader>
      <DialogTitle className="text-sm">{t("common.import-photos")}</DialogTitle>
      <DialogDescription className="text-xs">{t("import.import-dialog.add-photos-to-your")}</DialogDescription>
    </DialogHeader>
  )
}
