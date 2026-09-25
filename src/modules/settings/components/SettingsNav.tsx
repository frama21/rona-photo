import { useAppStore } from "@/app/stores"
import { cn } from "@/shared/helpers/cn.helper"
import { useT } from "@/shared/i18n"
import { SECTIONS } from "../constants/settings.constant"

/**
 * The section list. The section lives in the store so callers can deep-link into it — the Welcome footer's About
 * link opens this dialog already on About.
 */
export function SettingsNav() {
  const t = useT()
  const section = useAppStore(s => s.ui.settingsSection)
  const setSection = useAppStore(s => s.ui.setSettingsSection)
  return (
    <nav
      aria-label={t("settings.settings-dialog.settings-sections")}
      className="min-w-0 shrink-0 border-b border-panel-border pb-2 sm:w-36 sm:border-b-0 sm:border-r sm:pb-0 sm:pr-2"
    >
      <ul className="no-scrollbar -m-0.5 flex gap-0.5 overflow-x-auto p-0.5 sm:m-0 sm:block sm:p-0 sm:space-y-0.5">
        {SECTIONS.map(s => (
          <li key={s.id}>
            <button
              type="button"
              onClick={() => setSection(s.id)}
              aria-current={section === s.id ? "true" : undefined}
              className={cn(
                "w-full rounded-md px-2.5 py-1.5 text-left text-sm whitespace-nowrap transition-colors pointer-coarse:min-h-11",
                section === s.id
                  ? "bg-surface-hover text-foreground"
                  : "text-muted-foreground hover:bg-surface-hover hover:text-foreground"
              )}
            >
              {t(s.labelKey)}
            </button>
          </li>
        ))}
      </ul>
    </nav>
  )
}
