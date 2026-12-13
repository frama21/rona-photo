/** Keyboard shortcut reference + rebinding dialog (UID §11.1, FR-SYS-003). Composition only. */
import { ModalFrame } from "@/shared/components/ModalFrame"
import { ShortcutsPanel } from "@/shared/components/ShortcutsPanel/ShortcutsPanel"
import { ShortcutsHeader } from "../components/ShortcutsHeader"
import { onShortcutsHelpOpenChange } from "../helpers/shortcuts-help.helpers"

export function ShortcutsHelpDialog() {
  return (
    <ModalFrame id="shortcuts-help" className="max-w-lg" onOpenChange={onShortcutsHelpOpenChange}>
      <ShortcutsHeader />
      <ShortcutsPanel />
    </ModalFrame>
  )
}
