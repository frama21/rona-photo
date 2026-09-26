/** Settings dialog (UID §14.4): left section nav + content pane. Composition only. */
import { ModalFrame } from "@/shared/components/modal-frame"
import { SettingsContent } from "./components/SettingsContent"
import { SettingsHeader } from "./components/SettingsHeader"
import { SettingsNav } from "./components/SettingsNav"

export function SettingsDialog() {
  return (
    <ModalFrame id="settings" className="max-w-2xl">
      <SettingsHeader />
      <div className="flex min-h-72 min-w-0 flex-col gap-3 sm:flex-row sm:gap-4">
        <SettingsNav />
        <SettingsContent />
      </div>
    </ModalFrame>
  )
}
