import { createStore } from "zustand/vanilla"
import { defaultChecked } from "../helpers"
import type { PresetSyncState } from "../types"
import { bindStore } from "@/shared/helpers"

/** The Sync dialog's ticked panels. Reset to the defaults each time it opens. Never persisted. */
export const usePresetSyncStore = bindStore(
  createStore<PresetSyncState>()(set => ({
    checked: defaultChecked(),
    togglePanel: (panel, on) =>
      set(s => ({ checked: on ? [...s.checked, panel] : s.checked.filter(p => p !== panel) })),
    reset: () => set({ checked: defaultChecked() })
  }))
)
