import { DESKTOP_QUERY } from "@/app/config/breakpoints.config"
import type { DevelopUiState } from "../types/develop-ui.types"

/**
 * Whether the mobile sheet shows a panel (Edit tools, Masks or Presets).
 * @param s - Develop's UI state.
 * @returns True while a panel sheet is open.
 */
export function isSheetOpen(s: DevelopUiState): boolean {
  return s.mobileBottomSheet === "tools" || s.mobileBottomSheet === "masks" || s.mobileBottomSheet === "presets"
}

/**
 * Whether the Edit tab's tool row is showing.
 * @param s - Develop's UI state.
 * @returns True on the Edit tab with its sheet open.
 */
export function isEditOpen(s: DevelopUiState): boolean {
  return s.mobileBottomSheet === "tools" && s.mobileSection === "edit"
}

/**
 * The panel the mobile sheet shows.
 * @param s - Develop's UI state.
 * @returns The panel id.
 */
export function sheetSectionOf(s: DevelopUiState): string {
  if (s.mobileBottomSheet === "masks") return "masks"
  if (s.mobileBottomSheet === "presets") return "presets"
  return isEditOpen(s) ? s.mobileEditTool : s.mobileSection
}

/**
 * Mobile: while a panel is open the photo slides up to centre in the part of the screen the glass stack leaves
 * visible (still full size — only a pinch zooms), and back down when it closes. Measured, so any panel height works.
 * @param s - Develop's UI state.
 * @returns How far to lift the photo, in px (0 on desktop or with no panel).
 */
export function photoLift(s: DevelopUiState): number {
  if (!isSheetOpen(s) || s.mobilePanelHidden || s.mobileStackHeight <= 0) return 0
  if (window.matchMedia(DESKTOP_QUERY).matches) return 0
  const navHeight = typeof document === "undefined" ? 0 : (document.querySelector("header")?.offsetHeight ?? 0)
  return Math.max(0, (s.mobileStackHeight - navHeight) / 2)
}
