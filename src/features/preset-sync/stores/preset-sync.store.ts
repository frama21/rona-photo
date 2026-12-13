import { create } from "zustand"
import { defaultChecked } from "../helpers/preset-sync.helpers"
import type { PresetSyncState } from "../types/preset-sync.types"

/** The Sync dialog's ticked panels. Reset to the defaults each time it opens. Never persisted. */
export const usePresetSyncStore = create<PresetSyncState>()(set => ({
  checked: defaultChecked(),
  togglePanel: (panel, on) =>
    set(s => ({ checked: on ? [...s.checked, panel] : s.checked.filter(p => p !== panel) })),
  reset: () => set({ checked: defaultChecked() })
}))
