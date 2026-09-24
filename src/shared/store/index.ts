import { create } from "zustand"
import { devtools, persist } from "zustand/middleware"
import { immer } from "zustand/middleware/immer"
import { createCatalogSlice } from "./slices/catalog-slice"
import { createEditorSlice } from "./slices/editor-slice"
import {
  createUISlice,
  DEFAULT_PREFERENCES,
  normalizeAccent,
  normalizeLocale,
  normalizeTheme
} from "./slices/ui-slice"
import { createStatusSlice } from "./slices/status-slice"
import { migratePrefs, PREFS_VERSION } from "./migrations"
import type { AppStore } from "./types"

export const useAppStore = create<AppStore>()(
  devtools(
    persist(
      immer((set, get, api) => ({
        catalog: createCatalogSlice(set, get, api),
        editor: createEditorSlice(set, get, api),
        ui: createUISlice(set, get, api),
        status: createStatusSlice(set, get, api)
      })),
      {
        name: "lumen-store",
        version: PREFS_VERSION,
        migrate: migratePrefs,
        // Persist UI preferences only (TDD §4.3); project data lives in OPFS
        partialize: state => ({
          ui: {
            theme: state.ui.theme,
            accentColor: state.ui.accentColor,
            locale: state.ui.locale,
            defaultExportQuality: state.ui.defaultExportQuality,
            cropGuide: state.ui.cropGuide,
            gpuBackend: state.ui.gpuBackend,
            notifyOnExport: state.ui.notifyOnExport,
            sidebarOpen: state.ui.sidebarOpen,
            panelOpen: state.ui.panelOpen,
            filmstripVisible: state.ui.filmstripVisible,
            openPanels: state.ui.openPanels,
            shortcutOverrides: state.ui.shortcutOverrides,
            singleKeyShortcuts: state.ui.singleKeyShortcuts
          },
          catalog: {
            gridThumbSize: state.catalog.gridThumbSize
          }
        }),
        merge: (persisted, current) => {
          const p = persisted as Partial<AppStore> | undefined
          if (!p) return current
          const ui = { ...current.ui, ...(p.ui ?? {}) }
          // Migrate the retired 'system' theme from older persisted stores.
          ui.theme = normalizeTheme(ui.theme)
          // The retired v1.x 'amber' accent (and anything unknown) becomes the default blue (SRS-DSN-005).
          ui.accentColor = normalizeAccent(ui.accentColor)
          ui.locale = normalizeLocale(ui.locale)
          // The removed "Interface density" preference must not linger from any stored shape (incl. unversioned v1.3.0).
          delete (ui as Record<string, unknown>).density
          return {
            ...current,
            ui,
            catalog: { ...current.catalog, ...(p.catalog ?? {}) }
          }
        }
      }
    ),
    { name: "lumen" }
  )
)

export type { AppStore } from "./types"
export * from "./types"

/**
 * Whether the Masking panel is open — the desktop accordion section or the
 * mobile bottom sheet. Shared by the render pipeline (red overlay) and the
 * on-canvas gizmo so both hide together when the panel closes.
 * @param s - The store state.
 * @returns True when the Masking panel is open.
 */
export const selectIsMaskingPanelOpen = (s: AppStore): boolean =>
  s.ui.openPanels[0] === "masking" || s.ui.mobileBottomSheet === "masks"

/** Shipped defaults for the persisted UI preferences (used by "Copy diagnostics", SRS-FTR-040, to list non-default ones). */
export { DEFAULT_PREFERENCES }
