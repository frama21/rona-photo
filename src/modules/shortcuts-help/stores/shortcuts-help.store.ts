import { create } from "zustand"
import type { ShortcutsHelpState } from "../types/shortcuts-help.types"

/** The shortcut dialog's rebinding state, shared by the rows, the capture listener and the conflict message. */
export const useShortcutsHelpStore = create<ShortcutsHelpState>()(set => ({
  capturing: null,
  conflict: null,
  setCapturing: action => set({ capturing: action }),
  setConflict: message => set({ conflict: message })
}))
