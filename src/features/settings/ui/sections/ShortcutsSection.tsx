import { useAppStore } from "@/shared/store"
import { Button, Label, Switch } from "@/shared/components/ui"
import { useT } from "@/shared/i18n"

export function ShortcutsSection() {
  const t = useT()

  const setShortcutsHelpOpen = useAppStore(s => s.ui.setShortcutsHelpOpen)
  const singleKey = useAppStore(s => s.ui.singleKeyShortcuts)
  const setSingleKey = useAppStore(s => s.ui.setSingleKeyShortcuts)
  return (
    <div className="space-y-3">
      <p className="text-sm text-muted-foreground">
        {t("settings.shortcuts-section.lumen-supports-lightroom-style")}
      </p>
      <div className="flex items-start justify-between gap-3">
        <div className="space-y-0.5">
          <Label htmlFor="single-key-shortcuts" className="text-sm">
            {t("settings.shortcuts-section.single-key")}
          </Label>
          <p className="text-xs text-muted-foreground">{t("settings.shortcuts-section.single-key-note")}</p>
        </div>
        <Switch id="single-key-shortcuts" checked={singleKey} onCheckedChange={setSingleKey} />
      </div>
      <Button variant="outline" size="sm" onClick={() => setShortcutsHelpOpen(true)}>
        {t("settings.shortcuts-section.view-keyboard-shortcuts")}
      </Button>
    </div>
  )
}
