import { lazy, Suspense } from "react"
import { useAppStore } from "@/app/stores"
import { PanelFallback } from "@/shared/components/ui"
import { AboutSection } from "./sections/AboutSection"
import { useFinePointer } from "../hooks/use-fine-pointer.hook"
import { ClaudeCodeSection } from "./sections/ClaudeCodeSection"
import { AppearanceSection } from "./sections/AppearanceSection"
import { PerformanceSection } from "./sections/PerformanceSection"
import { ShortcutsPanel } from "@/shared/components/shortcuts-panel/ShortcutsPanel"
import { StorageSection } from "./sections/StorageSection"

// The changelog text and its parser stay out of the Settings chunk until the section is opened.
const ChangelogSection = lazy(() => import("./changelog/ChangelogSection"))

/** The selected section's pane. */
export function SettingsContent() {
  const section = useAppStore(s => s.ui.settingsSection)
  const fine = useFinePointer()
  return (
    <div
      role="tabpanel"
      id="settings-panel"
      aria-labelledby={`settings-tab-${section}`}
      className="min-w-0 flex-1 scroll-py-4 overflow-y-auto p-4 sm:px-6 sm:pt-2 sm:pb-6"
    >
      {section === "appearance" && <AppearanceSection />}
      {section === "shortcuts" && <ShortcutsPanel listClassName="max-h-none overflow-visible pr-0" />}
      {section === "performance" && <PerformanceSection />}
      {section === "storage" && <StorageSection />}
      {section === "claude-code" && fine && <ClaudeCodeSection />}
      {section === "changelog" && (
        <Suspense fallback={<PanelFallback rows={4} />}>
          <ChangelogSection />
        </Suspense>
      )}
      {section === "about" && <AboutSection />}
    </div>
  )
}
