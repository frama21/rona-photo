import { DialogDescription, DialogHeader, DialogTitle } from "@/shared/components/ui"
import { useT } from "@/shared/i18n"

/** The dialog's title and one-line intro. */
export function WorkflowHeader() {
  const t = useT()
  return (
    <DialogHeader>
      <DialogTitle>{t("suite.workflow-dialog.title")}</DialogTitle>
      <DialogDescription>{t("suite.workflow-dialog.intro")}</DialogDescription>
    </DialogHeader>
  )
}
