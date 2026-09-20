import { useAppStore } from "@shared/store"
import { Button } from "@shared/ui"
import { useT } from "@shared/i18n"

export function ShortcutsSection() {
  const t = useT()

  const setShortcutsHelpOpen = useAppStore(s => s.ui.setShortcutsHelpOpen)
  return (
    <div className="space-y-3">
      <p className="text-sm text-muted-foreground">
        {t("settings.shortcuts-section.lumen-supports-lightroom-style")}
      </p>
      <Button variant="outline" size="sm" onClick={() => setShortcutsHelpOpen(true)}>
        {t("settings.shortcuts-section.view-keyboard-shortcuts")}
      </Button>
    </div>
  )
}
