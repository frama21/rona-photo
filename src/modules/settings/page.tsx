/** Settings dialog (UID §14.4): left section nav + content pane. */
import { useAppStore } from "@/app/stores"
import type { SettingsSection } from "@/app/stores"
import { cn } from "@/shared/helpers/cn.helper"
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/shared/components/ui"
import { GeneralSection } from "./components/sections/GeneralSection"
import { AppearanceSection } from "./components/sections/AppearanceSection"
import { PerformanceSection } from "./components/sections/PerformanceSection"
import { ShortcutsSection } from "./components/sections/ShortcutsSection"
import { StorageSection } from "./components/sections/StorageSection"
import { AboutSection } from "./components/sections/AboutSection"
import { useT, type MessageKey } from "@/shared/i18n"

const SECTIONS: Array<{ id: SettingsSection; labelKey: MessageKey }> = [
  { id: "general", labelKey: "settings.section.general" },
  { id: "appearance", labelKey: "settings.section.appearance" },
  { id: "performance", labelKey: "settings.section.performance" },
  { id: "shortcuts", labelKey: "settings.section.shortcuts" },
  { id: "storage", labelKey: "settings.section.storage" },
  { id: "about", labelKey: "settings.section.about" }
]

export function SettingsDialog() {
  const t = useT()

  const open = useAppStore(s => s.ui.settingsOpen)
  const setOpen = useAppStore(s => s.ui.setSettingsOpen)
  // The section lives in the store so callers can deep-link into it — the
  // Welcome footer's About link opens this dialog already on About.
  const section = useAppStore(s => s.ui.settingsSection)
  const setSection = useAppStore(s => s.ui.setSettingsSection)

  return (
    <Dialog open={open} onOpenChange={next => setOpen(next)}>
      <DialogContent className="max-w-2xl">
        <DialogHeader>
          <DialogTitle>{t("common.settings")}</DialogTitle>
          <DialogDescription className="sr-only">
            {t("settings.settings-dialog.application-settings-and-preferences")}
          </DialogDescription>
        </DialogHeader>
        <div className="flex min-h-72 min-w-0 flex-col gap-3 sm:flex-row sm:gap-4">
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
          <div className="min-w-0 flex-1 py-1">
            {section === "general" && <GeneralSection />}
            {section === "appearance" && <AppearanceSection />}
            {section === "performance" && <PerformanceSection />}
            {section === "shortcuts" && <ShortcutsSection />}
            {section === "storage" && <StorageSection />}
            {section === "about" && <AboutSection />}
          </div>
        </div>
      </DialogContent>
    </Dialog>
  )
}
