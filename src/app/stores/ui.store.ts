import type { StateCreator } from "zustand"
import type { AppStore, ModalId, UISlice } from "./types"
import { createPreferences } from "./preferences.store"

export { DEFAULT_PREFERENCES, normalizeAccent, normalizeLocale, normalizeTheme } from "./preferences.store"

type Creator = StateCreator<AppStore, [["zustand/immer", never]], [], UISlice>

/** Each modal's open flag (the flags every dialog, and Back-closes-overlay, already read). */
const MODAL_FLAG = {
  settings: "settingsOpen",
  import: "importDialogOpen",
  export: "exportDialogOpen",
  diagnostics: "diagnosticsOpen",
  "shortcuts-help": "shortcutsHelpOpen",
  enhance: "enhanceDialogOpen",
  "preset-sync": "presetSyncOpen"
} as const satisfies Record<ModalId, keyof UISlice>

/**
 * Whether a modal is open.
 * @param ui - The UI slice.
 * @param id - The modal.
 * @returns True while it is open.
 */
export function isModalOpen(ui: UISlice, id: ModalId): boolean {
  return ui[MODAL_FLAG[id]]
}

/**
 * The UI slice: current view, open panels and dialogs, and other interface state; preferences come from
 * preferences.store.ts.
 * @param set - Zustand (immer) state setter.
 * @returns The UI slice.
 */
export const createUISlice: Creator = set => ({
  view: "welcome",
  ...createPreferences(set),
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
  presetSyncOpen: false,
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
  setAutoSync: on =>
    set(s => {
      s.ui.autoSync = on
    }),
  toggleLightsOut: () =>
    set(s => {
      s.ui.lightsOut = !s.ui.lightsOut
    }),
  setMobileSidebarOpen: open =>
    set(s => {
      s.ui.mobileSidebarOpen = open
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
  setPresetSyncOpen: open =>
    set(s => {
      s.ui.presetSyncOpen = open
    }),
  openModal: (id, opts) =>
    set(s => {
      if (id === "settings" && opts?.section) s.ui.settingsSection = opts.section
      if (id === "enhance" && opts?.imageIds) s.ui.enhanceTargetIds = opts.imageIds
      s.ui[MODAL_FLAG[id]] = true
    }),
  closeModal: id =>
    set(s => {
      s.ui[MODAL_FLAG[id]] = false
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
    })
})
