import { createStore } from "zustand/vanilla"
import type { DevelopUiState } from "../types"
import { bindStore } from "@/shared/helpers"

/** Develop's own UI state (ADR-0021: app/stores holds only app-wide state). */
export const useDevelopUiStore = bindStore(
  createStore<DevelopUiState>()(set => ({
    mobileBottomSheet: "none",
    mobilePhotoInfoOpen: false,
    lastSpotTool: "heal",
    rawPreview: "none",
    straightenHintSeen: false,
    mobileSection: "edit",
    mobileEditTool: "light",
    mobilePanelHidden: false,
    mobileStackHeight: 0,
    mobileCurve: null,
    setMobileBottomSheet: sheet => set({ mobileBottomSheet: sheet }),
    setMobilePhotoInfoOpen: open => set({ mobilePhotoInfoOpen: open }),
    setLastSpotTool: tool => set({ lastSpotTool: tool }),
    setRawPreview: stage => set({ rawPreview: stage }),
    markStraightenHintSeen: () => set({ straightenHintSeen: true }),
    setMobileChrome: patch => set(patch),
    resetMobileChrome: () =>
      set({
        mobileSection: "edit",
        mobileEditTool: "light",
        mobilePanelHidden: false,
        mobileStackHeight: 0,
        mobileCurve: null
      })
  }))
)
