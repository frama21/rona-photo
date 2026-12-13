import { create } from "zustand"
import type { GuideUprightState } from "../types/guide-upright.types"

/** Guided Upright's drawn guides (overlay + toolbar). Cleared when the overlay unmounts. Never persisted. */
export const useGuideUprightStore = create<GuideUprightState>()(set => ({
  segments: [],
  setSegments: next => set({ segments: next })
}))
