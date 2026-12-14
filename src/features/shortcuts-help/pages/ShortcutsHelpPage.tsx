/** Keyboard shortcut reference + rebinding dialog (UID §11.1, FR-SYS-003). Composition only. */
import { ModalFrame } from "@/shared/components/ModalFrame"
import { ShortcutsPanel } from "@/shared/components/ShortcutsPanel"
import { ShortcutsHeader } from "../components"
import { onShortcutsHelpOpenChange } from "../helpers"

export function ShortcutsHelpDialog() {
  return (
    <ModalFrame id="shortcuts-help" className="max-w-lg" onOpenChange={onShortcutsHelpOpenChange}>
      <ShortcutsHeader />
      <ShortcutsPanel />
    </ModalFrame>
  )
}
