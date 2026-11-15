import type { ShortcutAction, ShortcutDef } from "@/app/config/shortcuts.config"

/** Rebinding state: the action waiting for its new key, and the last refused binding's message. */
export interface ShortcutsHelpState {
  capturing: ShortcutAction | null
  conflict: string | null
  setCapturing: (action: ShortcutAction | null) => void
  setConflict: (message: string | null) => void
}

export interface ShortcutKeysProps {
  def: ShortcutDef
}

export interface ShortcutRowProps {
  action: ShortcutAction
}
