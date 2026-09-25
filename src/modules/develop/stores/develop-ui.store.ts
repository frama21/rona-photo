import { create } from "zustand"
import type { DevelopUiState } from "../types/develop-ui.types"

/** Develop's own UI state (ADR-0021: app/stores holds only app-wide state). */
export const useDevelopUiStore = create<DevelopUiState>()(set => ({
  mobileBottomSheet: "none",
  mobilePhotoInfoOpen: false,
  setMobileBottomSheet: sheet => set({ mobileBottomSheet: sheet }),
  setMobilePhotoInfoOpen: open => set({ mobilePhotoInfoOpen: open })
}))
