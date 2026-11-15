/** Keyboard shortcut reference + rebinding dialog (UID §11.1, FR-SYS-003). Composition only. */
import { ModalFrame } from "@/shared/components/modal-frame"
import { ShortcutsPanel } from "@/shared/components/shortcuts-panel/ShortcutsPanel"
import { ShortcutsHeader } from "./components/ShortcutsHeader"
import { onShortcutsHelpOpenChange } from "./helpers/shortcuts-help.helper"

export function ShortcutsHelpDialog() {
  return (
    <ModalFrame id="shortcuts-help" className="max-w-lg" onOpenChange={onShortcutsHelpOpenChange}>
      <ShortcutsHeader />
      <ShortcutsPanel />
    </ModalFrame>
  )
}
