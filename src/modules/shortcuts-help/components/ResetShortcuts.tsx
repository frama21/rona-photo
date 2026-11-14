import { RotateCcw } from "lucide-react"
import { useAppStore } from "@/app/stores"
import { Button } from "@/shared/components/ui"
import { useT } from "@/shared/i18n"

/** "Reset shortcuts to defaults", shown once any shortcut is customised. */
export function ResetShortcuts() {
  const t = useT()
  const hasOverrides = useAppStore(s => Object.keys(s.ui.shortcutOverrides).length > 0)
  if (!hasOverrides) return null
  return (
    <div className="flex justify-end border-t border-panel-border pt-3">
      <Button variant="outlined" size="small" onClick={() => useAppStore.getState().ui.resetShortcutOverrides()}>
        <RotateCcw aria-hidden className="mr-1.5 size-3.5" />
        {t("shortcuts.shortcuts-help-dialog.reset-shortcuts-to-defaults")}
      </Button>
    </div>
  )
}
