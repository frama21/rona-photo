/**
 * User preferences (ADR-0020): they live in the `ui` slice so the persisted `rona-store` shape (`ui.theme`, …) stays
 * byte-identical; this file owns them, ui.store.ts spreads them in.
 */

import { detectLocale, setLocale as applyLocale, type Locale } from "@/shared/i18n"
import { i18nConfig } from "@/app/config/i18n.config"
import type { AccentColor, Theme, UISlice } from "./types/stores.types"
import type { Set, PreferenceKey } from "./types/preferences.types"
import { ACCENTS, DEFAULT_PREFERENCES } from "./constants/preferences.constants"

/**
 * RONA offers only light/dark and ships dark-first. Older persisted stores may
 * still hold the retired 'system' value — resolve anything unexpected to dark,
 * deterministically, so the pre-paint theme-init.ts and this agree in every
 * case (avoids a light↔dark flash on load).
 * @param value - The stored theme.
 * @returns `light` or `dark`.
 */
export function normalizeTheme(value: unknown): Theme {
  return value === "light" ? "light" : "dark"
}

/**
 * Five accents (SRS-DSN-005); a missing or retired id — v1.x "amber" — resolves to the default, ember (ADR-0035).
 * @param value - The stored accent id.
 * @returns A supported accent.
 */
export function normalizeAccent(value: unknown): AccentColor {
  return ACCENTS.includes(value as AccentColor) ? (value as AccentColor) : "ember"
}

/**
 * A stored locale that is not one of ours resolves to the browser's language (SRS-I18-003).
 * @param value - The stored locale.
 * @returns A supported locale.
 */
export function normalizeLocale(value: unknown): Locale {
  return (i18nConfig.locales as readonly unknown[]).includes(value)
    ? (value as Locale)
    : detectLocale(undefined, i18nConfig.locales)
}

/**
 * The preferences part of the UI slice.
 * @param set - Zustand (immer) state setter.
 * @returns Preference state and setters.
 */
export function createPreferences(set: Set): Pick<UISlice, PreferenceKey> {
  return {
    ...DEFAULT_PREFERENCES,
    locale: detectLocale(undefined, i18nConfig.locales),
    openPanels: [...DEFAULT_PREFERENCES.openPanels],
    shortcutOverrides: { ...DEFAULT_PREFERENCES.shortcutOverrides },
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
    setMobileHistogram: on =>
      set(s => {
        s.ui.mobileHistogram = on
      }),
    setShowShortcutHints: on =>
      set(s => {
        s.ui.showShortcutHints = on
      }),
    setReduceMotion: on =>
      set(s => {
        s.ui.reduceMotion = on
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
    toggleSidebar: () =>
      set(s => {
        s.ui.sidebarOpen = !s.ui.sidebarOpen
      }),
    togglePanel: () =>
      set(s => {
        s.ui.panelOpen = !s.ui.panelOpen
      }),
    toggleFilmstrip: () =>
      set(s => {
        s.ui.filmstripVisible = !s.ui.filmstripVisible
      }),
    setOpenPanels: panels =>
      set(s => {
        s.ui.openPanels = panels
      })
  }
}
