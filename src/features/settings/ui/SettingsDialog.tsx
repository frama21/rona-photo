/** Settings dialog (UID §14.4): left section nav + content pane. */
import { useAppStore } from "@shared/store"
import type { SettingsSection } from "@shared/store"
import { cn } from "@shared/lib/cn"
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@shared/ui"
import { GeneralSection } from "./sections/GeneralSection"
import { AppearanceSection } from "./sections/AppearanceSection"
import { PerformanceSection } from "./sections/PerformanceSection"
import { ShortcutsSection } from "./sections/ShortcutsSection"
import { StorageSection } from "./sections/StorageSection"
import { AboutSection } from "./sections/AboutSection"
import { useT } from "@shared/i18n"

const SECTIONS: Array<{ id: SettingsSection; label: string }> = [
  { id: "general", label: "General" },
  { id: "appearance", label: "Appearance" },
  { id: "performance", label: "Performance" },
  { id: "shortcuts", label: "Shortcuts" },
  { id: "storage", label: "Storage" },
  { id: "about", label: "About" }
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
          <DialogTitle>{t("settings.settings-dialog.settings")}</DialogTitle>
          <DialogDescription className="sr-only">
            {t("settings.settings-dialog.application-settings-and-preferences")}
          </DialogDescription>
        </DialogHeader>
        <div className="flex min-h-72 gap-4">
          <nav
            aria-label={t("settings.settings-dialog.settings-sections")}
            className="w-36 shrink-0 border-r border-panel-border pr-2"
          >
            <ul className="space-y-0.5">
              {SECTIONS.map(s => (
                <li key={s.id}>
                  <button
                    type="button"
                    onClick={() => setSection(s.id)}
                    aria-current={section === s.id ? "true" : undefined}
                    className={cn(
                      "w-full rounded-md px-2.5 py-1.5 text-left text-sm transition-colors",
                      section === s.id
                        ? "bg-surface-hover text-foreground"
                        : "text-muted-foreground hover:bg-surface-hover hover:text-foreground"
                    )}
                  >
                    {s.label}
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
