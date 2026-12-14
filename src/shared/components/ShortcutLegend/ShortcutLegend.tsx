import { useAppStore } from "@/app/stores"
import { useT } from "@/shared/i18n"
import { LegendKeys } from "./LegendKeys"
import { LEGEND_ITEMS } from "./constants"

/**
 * The few most useful shortcuts under the work area, so they get learned without being told. Shown in the desktop layout
 * only (`md`): the phone layout (`max-md`, narrow window or touch screen) hides it (design system ShortcutHelp).
 */
export function ShortcutLegend({ screen }: Readonly<{ screen: keyof typeof LEGEND_ITEMS }>) {
  const t = useT()
  const show = useAppStore(s => s.ui.showShortcutHints)
  const singleKey = useAppStore(s => s.ui.singleKeyShortcuts)
  if (!show || !singleKey) return null
  return (
    <div
      role="note"
      aria-label={t("common.shortcut-legend.label")}
      className="flex shrink-0 flex-wrap gap-x-6 gap-y-1 border-t border-panel-border bg-toolbar px-3 py-1.5 text-xs text-muted-foreground max-md:hidden"
    >
      {LEGEND_ITEMS[screen].map(item => (
        <span key={item.labelKey} className="inline-flex items-center gap-2">
          <LegendKeys item={item} />
          <span>{t(item.labelKey)}</span>
        </span>
      ))}
    </div>
  )
}
