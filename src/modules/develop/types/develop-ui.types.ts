import type { CurveMode } from "../components/edit-panel/types/tone-curve.types"
import type { ToolType } from "./editor.types"

/** Which mobile bottom sheet is open in Develop. */
export type MobileSheet = "none" | "tools" | "presets" | "export" | "masks"

/**
 * Where a cold RAW's open is (ADR-0050): `jpeg` shows the camera preview, view-only; `interim` is editable on the
 * half-size decode while the full one refines it; `none` is the RAW's own final pixels (or not a cold open).
 */
export type RawPreviewStage = "none" | "jpeg" | "interim"

/** Develop screen state that no other screen reads: transient, never persisted. */
export interface DevelopUiState {
  mobileBottomSheet: MobileSheet
  /** The phone photo-info dialog (opened from the navbar "i" button). */
  mobilePhotoInfoOpen: boolean
  /** The spot tool (heal, clone, red-eye) the phone Retouch panel reopens with. */
  lastSpotTool: ToolType
  /** How far the open RAW's cold open has come (ADR-0050). Editing is off while it is `jpeg`. */
  rawPreview: RawPreviewStage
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
  /** Phone Curve mode (DS GraphEditor): the graph over the photo and the Curve bar in place of the sheet; null = off. */
  mobileCurve: CurveMode | null
  setMobileBottomSheet: (sheet: MobileSheet) => void
  setMobilePhotoInfoOpen: (open: boolean) => void
  setLastSpotTool: (tool: ToolType) => void
  setRawPreview: (stage: RawPreviewStage) => void
  markStraightenHintSeen: () => void
  setMobileChrome: (
    patch: Partial<
      Pick<
        DevelopUiState,
        "mobileSection" | "mobileEditTool" | "mobilePanelHidden" | "mobileStackHeight" | "mobileCurve"
      >
    >
  ) => void
  /** Back to the first-open state (the chrome unmounts with Develop). */
  resetMobileChrome: () => void
}
