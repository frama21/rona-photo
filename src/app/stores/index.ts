import { createStore } from "zustand/vanilla"
import { devtools, persist } from "zustand/middleware"
import { immer } from "zustand/middleware/immer"
import { createCatalogSlice } from "./catalog.store"
import { createUISlice, normalizeAccent, normalizeLocale, normalizeTheme } from "./ui.store"
import { createStatusSlice } from "./status.store"
import { createMcpSlice } from "./mcp.store"
import { migratePrefs } from "./helpers"
import { PREFS_VERSION } from "./constants"
import { bindStore } from "@/shared/helpers"
import type { AppStore } from "./types"

export const useAppStore = bindStore(
  createStore<AppStore>()(
    devtools(
      persist(
        immer((set, get, api) => ({
          catalog: createCatalogSlice(set, get, api),
          ui: createUISlice(set, get, api),
          status: createStatusSlice(set, get, api),
          mcp: createMcpSlice(set, get, api)
        })),
        {
          name: "rona-store",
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
              singleKeyShortcuts: state.ui.singleKeyShortcuts,
              reduceMotion: state.ui.reduceMotion,
              showShortcutHints: state.ui.showShortcutHints,
              mobileHistogram: state.ui.mobileHistogram
            },
            catalog: {
              gridThumbSize: state.catalog.gridThumbSize
            },
            // The MCP bridge for AI agents: opt-in and the port, per origin; the status is live, never stored.
            mcp: { enabled: state.mcp.enabled, port: state.mcp.port }
          }),
          merge: (persisted, current) => {
            const p = persisted as Partial<AppStore> | undefined
            if (!p) return current
            const ui = { ...current.ui, ...p.ui }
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
              catalog: { ...current.catalog, ...p.catalog },
              mcp: { ...current.mcp, ...p.mcp, status: p.mcp?.enabled ? "waiting" : "off" }
            }
          }
        }
      ),
      { name: "rona" }
    )
  )
)

export type {
  AccentColor,
  AppStore,
  AppView,
  CatalogSlice,
  CatalogView,
  DbSaveStatus,
  FilterState,
  GpuBackend,
  McpBridgeStatus,
  McpSlice,
  ModalEntry,
  ModalId,
  Operation,
  RemovalSnapshot,
  SettingsSection,
  SortDirection,
  SortField,
  SortState,
  StatusSlice,
  Theme,
  ThumbSizeSetting,
  UISlice
} from "./types"

/** Shipped defaults for the persisted UI preferences (used by "Copy diagnostics", SRS-FTR-040, to list non-default ones). */
export { DEFAULT_PREFERENCES } from "./ui.store"
export { isModalOpen } from "./ui.store"
export { hasModal, registerModals } from "./services"
export { promptInstall, useInstallStore, watchInstall } from "./install.store"
