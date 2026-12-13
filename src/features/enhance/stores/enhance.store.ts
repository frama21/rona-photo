import { create } from "zustand"
import type { EnhanceState } from "../types/enhance.types"

/** The Enhancement dialog's choices (ADR-0021: module state in the module's store). Never persisted. */
export const useEnhanceStore = create<EnhanceState>()(set => ({
  selected: null,
  strength: 50,
  scale: 2,
  mode: "duplicate",
  models: { denoise: true, superres: true },
  set: patch => set(patch),
  reset: () => set({ selected: null, strength: 50, scale: 2, mode: "duplicate" })
}))
