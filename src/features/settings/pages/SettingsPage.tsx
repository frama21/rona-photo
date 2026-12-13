/** Settings dialog (UID §14.4): left section nav + content pane. Composition only. */
import { ModalFrame } from "@/shared/components/ModalFrame"
import { SettingsContent } from "../components/SettingsContent"
import { SettingsHeader } from "../components/SettingsHeader"
import { SettingsNav } from "../components/SettingsNav"

export function SettingsDialog() {
  return (
    <ModalFrame id="settings" layout="center" className="max-w-180 gap-0 overflow-hidden p-0">
      <SettingsHeader />
      {/* A fixed height (also on a phone, where this stays a centered dialog), so the dialog does not jump when the section changes; the pane scrolls on its own. */}
      <div className="flex h-[min(408px,70dvh)] min-h-0 min-w-0 flex-col sm:grid sm:grid-cols-[176px_minmax(0,1fr)] sm:grid-rows-[minmax(0,1fr)]">
        <SettingsNav />
        <SettingsContent />
      </div>
    </ModalFrame>
  )
}
