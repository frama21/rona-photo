import type { StateCreator } from "zustand"
import { detectLocale, LOCALES, setLocale as applyLocale, type Locale } from "@/shared/i18n"
import type { AccentColor, AppStore, Theme, UISlice } from "../types"

type Creator = StateCreator<AppStore, [["zustand/immer", never]], [], UISlice>

/**
 * LUMEN offers only light/dark and ships dark-first. Older persisted stores may
 * still hold the retired 'system' value — resolve anything unexpected to dark,
 * deterministically, so the pre-paint theme-init.js and this agree in every
 * case (avoids a light↔dark flash on load).
 * @param value - The stored theme.
 * @returns `light` or `dark`.
 */
export function normalizeTheme(value: unknown): Theme {
  return value === "light" ? "light" : "dark"
}

const ACCENTS: readonly AccentColor[] = ["blue", "violet", "emerald", "rose"]

/**
 * v2 has four accents (SRS-DSN-005); a missing or retired id — v1.x "amber" — resolves to the default, blue.
 * @param value - The stored accent id.
 * @returns A supported accent.
 */
export function normalizeAccent(value: unknown): AccentColor {
  return ACCENTS.includes(value as AccentColor) ? (value as AccentColor) : "blue"
}

/**
 * A stored locale that is not one of ours resolves to the browser's language (SRS-I18-003).
 * @param value - The stored locale.
 * @returns A supported locale.
 */
export function normalizeLocale(value: unknown): Locale {
  return (LOCALES as readonly unknown[]).includes(value) ? (value as Locale) : detectLocale()
}

/**
 * Shipped defaults for every preference the persist middleware writes.
 * "Reset to Defaults" (UID §14.4) replays this, so a new persisted preference
 * belongs here as well as in the initial state below.
 */
/** Exported for "Copy diagnostics" (SRS-FTR-040), which lists preferences that differ from these. */
export const DEFAULT_PREFERENCES = {
  theme: "dark",
  accentColor: "blue",
  defaultExportQuality: 85,
  cropGuide: "thirds",
  gpuBackend: "auto",
  notifyOnExport: false,
  sidebarOpen: true,
  panelOpen: true,
  filmstripVisible: true,
  openPanels: ["light"],
  shortcutOverrides: {},
  singleKeyShortcuts: true
} as const satisfies Partial<UISlice>

/**
 * The UI slice: current view, preferences, open panels and dialogs, and other interface state.
 * @param set - Zustand (immer) state setter.
 * @returns The UI slice.
 */
export const createUISlice: Creator = set => ({
  view: "welcome",
  ...DEFAULT_PREFERENCES,
  locale: detectLocale(),
  openPanels: [...DEFAULT_PREFERENCES.openPanels],
  shortcutOverrides: { ...DEFAULT_PREFERENCES.shortcutOverrides },
  lightsOut: false,
  autoSync: false,
  // Transient (never persisted): the mobile catalog drawer always starts closed
  // so a small screen opens on the photos, not the menu.
  mobileSidebarOpen: false,
  mobileBottomSheet: "none",
  importDialogOpen: false,
  exportDialogOpen: false,
  settingsOpen: false,
  settingsSection: "general",
  shortcutsHelpOpen: false,
  diagnosticsOpen: false,
  mobilePhotoInfoOpen: false,
  librarySelectionMode: false,
  updateReady: false,
  updateApplyRequested: false,
  enhanceDialogOpen: false,
  enhanceTargetIds: [],

  setView: view =>
    set(s => {
      s.ui.view = view
    }),
  setTheme: theme =>
    set(s => {
      s.ui.theme = theme
    }),
  setLocale: locale => {
    set(s => {
      s.ui.locale = locale
    })
    void applyLocale(locale) // loads the catalogue, flips <html lang>, re-renders subscribers
  },
  setAccentColor: color =>
    set(s => {
      s.ui.accentColor = color
    }),
  setDefaultExportQuality: quality =>
    set(s => {
      s.ui.defaultExportQuality = Math.min(100, Math.max(1, Math.round(quality)))
    }),
  setCropGuide: guide =>
    set(s => {
      s.ui.cropGuide = guide
    }),
  setGpuBackend: backend =>
    set(s => {
      s.ui.gpuBackend = backend
    }),
  setNotifyOnExport: on =>
    set(s => {
      s.ui.notifyOnExport = on
    }),
  setAutoSync: on =>
    set(s => {
      s.ui.autoSync = on
    }),
  resetPreferences: () =>
    set(s => {
      Object.assign(s.ui, DEFAULT_PREFERENCES, {
        openPanels: [...DEFAULT_PREFERENCES.openPanels],
        shortcutOverrides: {},
        lightsOut: false,
        autoSync: false
      })
    }),
  setSingleKeyShortcuts: on =>
    set(s => {
      s.ui.singleKeyShortcuts = on
    }),
  setShortcutOverride: (action, binding) =>
    set(s => {
      if (binding) s.ui.shortcutOverrides[action] = binding
      else delete s.ui.shortcutOverrides[action]
    }),
  resetShortcutOverrides: () =>
    set(s => {
      s.ui.shortcutOverrides = {}
    }),
  toggleLightsOut: () =>
    set(s => {
      s.ui.lightsOut = !s.ui.lightsOut
    }),
  toggleSidebar: () =>
    set(s => {
      s.ui.sidebarOpen = !s.ui.sidebarOpen
    }),
  setMobileSidebarOpen: open =>
    set(s => {
      s.ui.mobileSidebarOpen = open
    }),
  togglePanel: () =>
    set(s => {
      s.ui.panelOpen = !s.ui.panelOpen
    }),
  toggleFilmstrip: () =>
    set(s => {
      s.ui.filmstripVisible = !s.ui.filmstripVisible
    }),
  setMobileBottomSheet: sheet =>
    set(s => {
      s.ui.mobileBottomSheet = sheet
    }),
  setImportDialogOpen: open =>
    set(s => {
      s.ui.importDialogOpen = open
    }),
  setExportDialogOpen: open =>
    set(s => {
      s.ui.exportDialogOpen = open
    }),
  openEnhanceDialog: ids =>
    set(s => {
      s.ui.enhanceTargetIds = ids
      s.ui.enhanceDialogOpen = true
    }),
  closeEnhanceDialog: () =>
    set(s => {
      s.ui.enhanceDialogOpen = false
    }),
  setSettingsOpen: (open, section) =>
    set(s => {
      s.ui.settingsOpen = open
      if (section) s.ui.settingsSection = section
    }),
  setSettingsSection: section =>
    set(s => {
      s.ui.settingsSection = section
    }),
  setShortcutsHelpOpen: open =>
    set(s => {
      s.ui.shortcutsHelpOpen = open
    }),
  setDiagnosticsOpen: open =>
    set(s => {
      s.ui.diagnosticsOpen = open
    }),
  setMobilePhotoInfoOpen: open =>
    set(s => {
      s.ui.mobilePhotoInfoOpen = open
    }),
  setLibrarySelectionMode: on =>
    set(s => {
      s.ui.librarySelectionMode = on
    }),
  setUpdateReady: ready =>
    set(s => {
      s.ui.updateReady = ready
    }),
  requestUpdateApply: () =>
    set(s => {
      s.ui.updateApplyRequested = true
    }),
  setOpenPanels: panels =>
    set(s => {
      s.ui.openPanels = panels
    })
})
