import { useAppStore } from "@/app/stores"
import { Button, DialogFooter } from "@/shared/components/ui"
import { useT } from "@/shared/i18n"

/** The Close button, bottom right. */
export function WorkflowFooter() {
  const t = useT()
  return (
    <DialogFooter>
      <Button variant="text" size="regular" onClick={() => useAppStore.getState().ui.closeModal("suite-workflow")}>
        {t("suite.workflow-dialog.close")}
      </Button>
    </DialogFooter>
  )
}
