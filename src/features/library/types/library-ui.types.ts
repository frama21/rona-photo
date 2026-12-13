/** Library screen state that no other screen reads: transient, never persisted. */
export interface LibraryUiState {
  /** Mobile multi-select mode (long-press or the "Select" button). */
  selectionMode: boolean
  /** Mobile catalog drawer; always starts closed so a small screen opens on the photos. */
  mobileSidebarOpen: boolean
  setSelectionMode: (on: boolean) => void
  setMobileSidebarOpen: (open: boolean) => void
}
