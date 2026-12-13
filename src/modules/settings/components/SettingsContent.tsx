import { lazy, Suspense } from "react"
import { useAppStore } from "@/app/stores"
import { cn } from "@/shared/helpers/cn.helper"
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
      className={cn(
        "min-h-0 min-w-0 flex-1 scroll-py-4 p-4 [scrollbar-gutter:stable] sm:px-6 sm:pt-2 sm:pb-6",
        // The changelog owns the only scroller (it is virtualised); every other section scrolls here.
        section === "changelog" ? "flex flex-col overflow-hidden" : "overflow-y-auto"
      )}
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
