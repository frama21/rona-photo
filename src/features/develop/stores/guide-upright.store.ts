import { createStore } from "zustand/vanilla"
import type { GuideUprightState } from "../types"
import { bindStore } from "@/shared/helpers"

/** Guided Upright's drawn guides (overlay + toolbar). Cleared when the overlay unmounts. Never persisted. */
export const useGuideUprightStore = bindStore(
  createStore<GuideUprightState>()(set => ({
    segments: [],
    setSegments: next => set({ segments: next })
  }))
)
