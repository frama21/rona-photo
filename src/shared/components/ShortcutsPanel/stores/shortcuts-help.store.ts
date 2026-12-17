import { createStore } from "zustand/vanilla"
import type { ShortcutsHelpState } from "../types"
import { bindStore } from "@/shared/helpers"

/** The shortcut dialog's rebinding state, shared by the rows, the capture listener and the conflict message. */
export const useShortcutsHelpStore = bindStore(
  createStore<ShortcutsHelpState>()(set => ({
    capturing: null,
    conflict: null,
    setCapturing: action => set({ capturing: action }),
    setConflict: message => set({ conflict: message })
  }))
)
