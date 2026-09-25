/** Which mobile bottom sheet is open in Develop. */
export type MobileSheet = "none" | "tools" | "presets" | "export" | "masks"

/** Develop screen state that no other screen reads: transient, never persisted. */
export interface DevelopUiState {
  mobileBottomSheet: MobileSheet
  /** The phone photo-info dialog (opened from the navbar "i" button). */
  mobilePhotoInfoOpen: boolean
  setMobileBottomSheet: (sheet: MobileSheet) => void
  setMobilePhotoInfoOpen: (open: boolean) => void
}
