import type { MobileSheet } from "../types/develop-ui.types"

/**
 * Whether the Masking panel is open: the desktop accordion section or the mobile bottom sheet. The render pipeline
 * (red overlay) and the on-canvas gizmo both use it, so they hide together when the panel closes.
 * @param openPanels - The adjustment panel's open sections (a persisted preference).
 * @param sheet - The open mobile sheet.
 * @returns True when the Masking panel is open.
 */
export function isMaskingPanelOpen(openPanels: readonly string[], sheet: MobileSheet): boolean {
  return openPanels[0] === "masking" || sheet === "masks"
}
