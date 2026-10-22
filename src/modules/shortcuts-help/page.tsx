/** Keyboard shortcut reference + rebinding dialog (UID §11.1, FR-SYS-003). Composition only. */
import { ModalFrame } from "@/shared/components/modal-frame"
import { ConflictMessage } from "./components/ConflictMessage"
import { ResetShortcuts } from "./components/ResetShortcuts"
import { ShortcutList } from "./components/ShortcutList"
import { SingleKeyToggle } from "./components/SingleKeyToggle"
import { ShortcutsHeader } from "./components/ShortcutsHeader"
import { onShortcutsHelpOpenChange } from "./helpers/shortcuts-help.helper"

export function ShortcutsHelpDialog() {
  return (
    <ModalFrame id="shortcuts-help" className="max-w-lg" onOpenChange={onShortcutsHelpOpenChange}>
      <ShortcutsHeader />
      <SingleKeyToggle />
      <ShortcutList />
      <ConflictMessage />
      <ResetShortcuts />
    </ModalFrame>
  )
}
