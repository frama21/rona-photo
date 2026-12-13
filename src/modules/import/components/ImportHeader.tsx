import { DialogDescription, DialogHeader, DialogTitle } from "@/shared/components/ui"
import { useT } from "@/shared/i18n"

/** The Import dialog's title and description. */
export function ImportHeader() {
  const t = useT()
  return (
    <DialogHeader>
      <DialogTitle>{t("common.import-photos")}</DialogTitle>
      <DialogDescription>{t("import.import-dialog.add-photos-to-your")}</DialogDescription>
    </DialogHeader>
  )
}
