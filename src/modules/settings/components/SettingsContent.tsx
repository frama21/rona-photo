import { useAppStore } from "@/app/stores"
import { AboutSection } from "./sections/AboutSection"
import { AppearanceSection } from "./sections/AppearanceSection"
import { GeneralSection } from "./sections/GeneralSection"
import { PerformanceSection } from "./sections/PerformanceSection"
import { ShortcutsSection } from "./sections/ShortcutsSection"
import { StorageSection } from "./sections/StorageSection"

/** The selected section's pane. */
export function SettingsContent() {
  const section = useAppStore(s => s.ui.settingsSection)
  return (
    <div className="min-w-0 flex-1 py-1">
      {section === "general" && <GeneralSection />}
      {section === "appearance" && <AppearanceSection />}
      {section === "performance" && <PerformanceSection />}
      {section === "shortcuts" && <ShortcutsSection />}
      {section === "storage" && <StorageSection />}
      {section === "about" && <AboutSection />}
    </div>
  )
}
