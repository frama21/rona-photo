import { create } from "zustand"
import type { DevelopUiState } from "../types/develop-ui.types"

/** Develop's own UI state (ADR-0021: app/stores holds only app-wide state). */
export const useDevelopUiStore = create<DevelopUiState>()(set => ({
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
