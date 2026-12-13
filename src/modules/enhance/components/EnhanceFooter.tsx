import { useAppStore } from "@/app/stores"
import type { EnhanceOption } from "@/shared/services/enhance/types/enhance-image.types"
import { executeEnhancement } from "@/shared/services/enhance/helpers/enhance-run.helper"
import { Button, DialogFooter } from "@/shared/components/ui"
import { useT } from "@/shared/i18n"
import { useEnhanceTargets } from "../hooks/use-enhance-targets.hook"
import { useEnhanceStore } from "../stores/enhance.store"

/** Cancel and Run. */
export function EnhanceFooter() {
  const t = useT()
  const { rawTargets, rawCount } = useEnhanceTargets()
  const selected = useEnhanceStore(s => s.selected)
  const models = useEnhanceStore(s => s.models)
  const closeDialog = useAppStore(s => s.ui.closeEnhanceDialog)

  const selectedModelMissing =
    (selected === "denoise" && !models.denoise) || (selected === "superres" && !models.superres)

  // Fire the batch in the background and close immediately — progress + cancel
  // move to the status bar so the user can keep editing (and denoise is slow).
  /** Starts the chosen enhancement on the selected RAW photos and closes the dialog. */
  const run = () => {
    const { strength, scale, mode } = useEnhanceStore.getState()
    if (!selected || rawCount === 0) return
    const option: EnhanceOption =
      selected === "denoise" ? { type: "denoise", strength } : { type: "superres", scale }
    const targets = rawTargets
    closeDialog()
    void executeEnhancement(targets, option, mode)
  }

  return (
    <DialogFooter>
      <Button variant="text" size="regular" onClick={closeDialog}>
        {t("common.cancel")}
      </Button>
      <Button
        variant="flat"
        color="accent"
        size="regular"
        onClick={run}
        disabled={!selected || selectedModelMissing || rawCount === 0}
      >
        {rawCount > 1 ? t("ai.enhancement-dialog.run-many", { count: rawCount }) : t("ai.enhancement-dialog.run")}
      </Button>
    </DialogFooter>
  )
}
