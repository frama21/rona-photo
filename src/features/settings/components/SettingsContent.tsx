import { lazy, Suspense } from "react"
import { useAppStore } from "@/app/stores"
import { cn } from "@/shared/helpers"
import { PanelFallback } from "@/shared/components/ui"
import { AboutSection, AppearanceSection, McpSection, PerformanceSection, StorageSection } from "./sections"
import { useFinePointer } from "../hooks"
import { ShortcutsPanel } from "@/shared/components/ShortcutsPanel"

// The changelog text and its parser stay out of the Settings chunk until the section is opened.
const ChangelogSection = lazy(() => import("./changelog/ChangelogSection"))

/** The selected section's pane. */
export function SettingsContent() {
  const fine = useFinePointer()
  // The phone layout has no Shortcuts and no MCP (SettingsNav): such a section shows About.
  const section = useAppStore(s =>
    !fine && (s.ui.settingsSection === "shortcuts" || s.ui.settingsSection === "mcp")
      ? "about"
      : s.ui.settingsSection
  )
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
      {section === "shortcuts" && fine && <ShortcutsPanel listClassName="mr-0 max-h-none overflow-visible pr-0" />}
      {section === "performance" && <PerformanceSection />}
      {section === "storage" && <StorageSection />}
      {section === "mcp" && fine && <McpSection />}
      {section === "changelog" && (
        <Suspense fallback={<PanelFallback rows={4} />}>
          <ChangelogSection />
        </Suspense>
      )}
      {section === "about" && <AboutSection />}
    </div>
  )
}
