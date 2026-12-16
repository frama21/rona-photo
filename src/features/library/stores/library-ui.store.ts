import { createStore } from "zustand/vanilla"
import type { LibraryUiState } from "../types"
import { bindStore } from "@/shared/helpers"

/** The Library's own UI state (ADR-0021: app/stores holds only app-wide state). */
export const useLibraryUiStore = bindStore(
  createStore<LibraryUiState>()(set => ({
    selectionMode: false,
    mobileSidebarOpen: false,
    setSelectionMode: on => set({ selectionMode: on }),
    setMobileSidebarOpen: open => set({ mobileSidebarOpen: open })
  }))
)
