import { create } from "zustand"
import type { LibraryUiState } from "../types/library-ui.types"

/** The Library's own UI state (ADR-0021: app/stores holds only app-wide state). */
export const useLibraryUiStore = create<LibraryUiState>()(set => ({
  selectionMode: false,
  mobileSidebarOpen: false,
  setSelectionMode: on => set({ selectionMode: on }),
  setMobileSidebarOpen: open => set({ mobileSidebarOpen: open })
}))
