import { useAppStore } from "@/app/stores"
import { Label, Switch } from "@/shared/components/ui"
import { useT } from "@/shared/i18n"

/** Turns the single-character shortcuts (G, P, 1-5…) off for people who trigger them by accident (WCAG 2.1.4). */
export function SingleKeyToggle() {
  const t = useT()
  const singleKey = useAppStore(s => s.ui.singleKeyShortcuts)
  const setSingleKey = useAppStore(s => s.ui.setSingleKeyShortcuts)
  return (
    <div className="flex items-start justify-between gap-3 border-b border-border pb-4">
      <div className="space-y-0.5">
        <Label htmlFor="single-key-shortcuts" className="text-sm">
          {t("shortcuts.shortcuts-help-dialog.single-key")}
        </Label>
        <p className="text-xs text-muted-foreground">{t("shortcuts.shortcuts-help-dialog.single-key-note")}</p>
      </div>
      <Switch id="single-key-shortcuts" checked={singleKey} onCheckedChange={setSingleKey} />
    </div>
  )
}
