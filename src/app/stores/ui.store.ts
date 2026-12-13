import type { ModalId, UISlice } from "./types/stores.types"
import { createPreferences } from "./preferences.store"
import type { SliceCreator } from "./types/slice.types"
import { MODAL_FLAG } from "./constants/ui.constants"

export { normalizeAccent, normalizeLocale, normalizeTheme } from "./preferences.store"
export { DEFAULT_PREFERENCES } from "./constants/preferences.constants"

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
export const createUISlice: SliceCreator<UISlice> = set => ({
  view: "welcome",
  ...createPreferences(set),
  lightsOut: false,
  autoSync: false,
  rightPanelFloating: false,
  importDialogOpen: false,
  exportDialogOpen: false,
  settingsOpen: false,
  settingsSection: "about",
  shortcutsHelpOpen: false,
  diagnosticsOpen: false,
  presetSyncOpen: false,
  suiteWorkflowOpen: false,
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
  toggleRightPanelFloating: () =>
    set(s => {
      s.ui.rightPanelFloating = !s.ui.rightPanelFloating
    }),
  setRightPanelFloating: open =>
    set(s => {
      s.ui.rightPanelFloating = open
    }),
  toggleLightsOut: () =>
    set(s => {
      s.ui.lightsOut = !s.ui.lightsOut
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
      // Settings opens on About unless a section is asked for.
      if (open) s.ui.settingsSection = section ?? "about"
      else if (section) s.ui.settingsSection = section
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
      if (id === "settings") s.ui.settingsSection = opts?.section ?? "about"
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
  setUpdateReady: ready =>
    set(s => {
      s.ui.updateReady = ready
    }),
  requestUpdateApply: () =>
    set(s => {
      s.ui.updateApplyRequested = true
    })
})
