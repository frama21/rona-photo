import type { ToolType } from "./editor.types"

/** Which mobile bottom sheet is open in Develop. */
export type MobileSheet = "none" | "tools" | "presets" | "export" | "masks"

/** Develop screen state that no other screen reads: transient, never persisted. */
export interface DevelopUiState {
  mobileBottomSheet: MobileSheet
  /** The phone photo-info dialog (opened from the navbar "i" button). */
  mobilePhotoInfoOpen: boolean
  /** The spot tool (heal, clone, red-eye) the phone Retouch panel reopens with. */
  lastSpotTool: ToolType
  /** The open RAW is shown from its camera preview while the real decode runs (ADR-0030): not yet RAW pixels. */
  rawPreview: boolean
  /** The crop straighten hint shows once per session. */
  straightenHintSeen: boolean
  /** Mobile bottom-nav tab (edit | masks | presets | crop). */
  mobileSection: string
  /** Inside Edit, the chosen tool. */
  /** The Edit tool open in the phone sheet; "" shows the grid of tools. */
  mobileEditTool: string
  /** Re-tapping the active Edit tool tucks its sliders away (the tool row stays); tapping it again brings them back. */
  mobilePanelHidden: boolean
  /** Measured height of the mobile glass stack (panel + tool row + bottom bar). */
  mobileStackHeight: number
  setMobileBottomSheet: (sheet: MobileSheet) => void
  setMobilePhotoInfoOpen: (open: boolean) => void
  setLastSpotTool: (tool: ToolType) => void
  setRawPreview: (on: boolean) => void
  markStraightenHintSeen: () => void
  setMobileChrome: (
    patch: Partial<
      Pick<DevelopUiState, "mobileSection" | "mobileEditTool" | "mobilePanelHidden" | "mobileStackHeight">
    >
  ) => void
  /** Back to the first-open state (the chrome unmounts with Develop). */
  resetMobileChrome: () => void
}
