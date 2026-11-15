import { useAppStore } from "@/app/stores"
import { useT } from "@/shared/i18n"
import { Kbd } from "../ui"
import { LEGEND_ITEMS } from "./constants/shortcut-legend.constant"

/** The few most useful shortcuts under the work area, so they get learned without being told. Fine pointers only: a phone has no keyboard. */
export function ShortcutLegend({ screen }: Readonly<{ screen: keyof typeof LEGEND_ITEMS }>) {
  const t = useT()
  const show = useAppStore(s => s.ui.showShortcutHints)
  const singleKey = useAppStore(s => s.ui.singleKeyShortcuts)
  if (!show || !singleKey) return null
  return (
    <div
      role="note"
      aria-label={t("common.shortcut-legend.label")}
      className="hidden shrink-0 flex-wrap gap-x-4 gap-y-1 border-t border-panel-border bg-toolbar px-3 py-1.5 text-xs text-muted-foreground pointer-fine:flex"
    >
      {LEGEND_ITEMS[screen].map(item => (
        <span key={item.labelKey} className="inline-flex items-center gap-1">
          {item.keys.map(k => (
            <Kbd key={k}>{k}</Kbd>
          ))}
          <span>{t(item.labelKey)}</span>
        </span>
      ))}
    </div>
  )
}
