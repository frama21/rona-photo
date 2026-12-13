import type { AccentColor, UISlice } from "@/app/stores/types/stores.types"

export const ACCENTS: readonly AccentColor[] = ["ember", "teal", "blue"]

/**
 * Shipped defaults for every preference the persist middleware writes.
 * "Reset to Defaults" (UID §14.4) replays this, so a new persisted preference
 * belongs here as well as in the initial state below.
 */
/** Exported for "Copy diagnostics" (SRS-FTR-040), which lists preferences that differ from these. */
export const DEFAULT_PREFERENCES = {
  theme: "dark",
  accentColor: "ember",
  defaultExportQuality: 85,
  cropGuide: "thirds",
  gpuBackend: "auto",
  notifyOnExport: false,
  sidebarOpen: true,
  panelOpen: true,
  filmstripVisible: true,
  openPanels: ["light"],
  shortcutOverrides: {},
  singleKeyShortcuts: true,
  reduceMotion: false,
  showShortcutHints: true,
  mobileHistogram: true
} as const satisfies Partial<UISlice>
