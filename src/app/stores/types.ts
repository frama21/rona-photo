import type { GpuPreference } from "@/core/render/renderer"
import type { CropGuide, EditSettings, PanelKey } from "@/shared/entities/edit-settings"
import type { ShortcutAction, ShortcutBinding, ShortcutOverrides } from "@/app/config/shortcuts"
import type { ColorLabel, Flag, ImageRecord, Rating } from "@/shared/entities/image-record"
import type { Mask } from "@/shared/entities/masks"
import type { ExportPreset, Preset } from "@/shared/entities/preset"
import type {
  Collection,
  KeywordSet,
  ProjectMode,
  ProjectSettings,
  SmartCollection
} from "@/shared/entities/project-db"

// ---------------------------------------------------------------------------
// Catalog slice (TDD §4.2)
// ---------------------------------------------------------------------------

export type CatalogView = "grid" | "loupe" | "compare" | "survey"
export type SortField = "captureDate" | "importDate" | "fileName" | "rating" | "editTime" | "custom"
export type SortDirection = "asc" | "desc"
export type ThumbSizeSetting = "small" | "medium" | "large"

export interface FilterState {
  minRating: number
  labels: ColorLabel[]
  flags: Flag[]
  search: string
  fileType: "all" | "raw" | "non-raw"
  /** Active collection or smart collection id, null = All Photos. */
  collectionId: string | null
  smartCollectionId: string | null
  hideRejected: boolean
}

export interface SortState {
  field: SortField
  direction: SortDirection
}

export interface CatalogSlice {
  projectId: string | null
  projectName: string
  projectMode: ProjectMode
  projectSettings: ProjectSettings
  projectCreatedAt: string
  images: ImageRecord[]
  collections: Collection[]
  smartCollections: SmartCollection[]
  presets: Preset[]
  exportPresets: ExportPreset[]
  keywordSets: KeywordSet[]
  /** File names of the LUTs imported into this project (the mobile Presets ▸ LUT gallery). */
  luts: string[]
  /** The database was written by a newer build: edits stay in memory and are never saved (SRS-DAT-004). */
  readOnly: boolean

  selectedImageIds: string[]
  activeImageId: string | null
  filter: FilterState
  sort: SortState
  view: CatalogView
  /** Full settings snapshot from the last "Copy Edit" (mobile Library) — transient, never persisted. */
  copiedEditSettings: EditSettings | null
  gridThumbSize: ThumbSizeSetting

  /**
   * Which thumbnail generation currently exists on disk, per image id (absent =
   * the SOURCE/import generation). Kept OUT of the `images` array on purpose: a
   * regeneration completing must not mint a new `images` identity, or all ~44
   * mounted grid cells would re-render on every off-screen thumbnail write.
   */
  thumbSigs: Record<string, string>

  /** Project-level preferences (preview resolution, sidecar writing). */
  updateProjectSettings: (updates: Partial<ProjectSettings>) => void

  // Project lifecycle
  setProject: (db: {
    id: string
    name: string
    mode: ProjectMode
    settings: ProjectSettings
    createdAt: string
    images: ImageRecord[]
    collections: Collection[]
    smartCollections: SmartCollection[]
    presets: Preset[]
    exportPresets: ExportPreset[]
    keywordSets?: KeywordSet[]
    luts?: string[]
    thumbSigs: Record<string, string>
    readOnly?: boolean
  }) => void
  closeProject: () => void

  // Images
  addImages: (records: ImageRecord[]) => void
  removeImages: (ids: string[]) => void
  updateImage: (id: string, updates: Partial<ImageRecord>) => void

  // Selection
  selectImage: (id: string) => void
  setActiveImage: (id: string | null) => void
  toggleSelection: (id: string) => void
  rangeSelectTo: (id: string, visibleIds: string[]) => void
  selectAll: (visibleIds: string[]) => void
  clearSelection: () => void

  // Organization (PRD L2)
  setRating: (ids: string[], rating: Rating) => void
  setColorLabel: (ids: string[], label: ColorLabel) => void
  setFlag: (ids: string[], flag: Flag) => void
  addKeywords: (ids: string[], keywords: string[]) => void
  removeKeyword: (ids: string[], keyword: string) => void

  // Collections (PRD L1)
  createCollection: (name: string) => string
  renameCollection: (id: string, name: string) => void
  deleteCollection: (id: string) => void
  addToCollection: (imageIds: string[], collectionId: string) => void
  removeFromCollection: (imageIds: string[], collectionId: string) => void
  /** Reorders collections to match the given id order (drag-to-reorder). */
  reorderCollections: (orderedIds: string[]) => void
  /** Moves `dragId` to `targetId`'s slot inside a collection's manual order. */
  reorderInCollection: (collectionId: string, dragId: string, targetId: string) => void
  createSmartCollection: (sc: SmartCollection) => void
  deleteSmartCollection: (id: string) => void
  reorderSmartCollections: (orderedIds: string[]) => void
  /** Keyword sets (FR-META-005): create returns the new id. */
  createKeywordSet: (name: string, keywords: string[]) => string
  updateKeywordSet: (id: string, updates: Partial<Pick<KeywordSet, "name" | "keywords">>) => void
  /** Adds an imported LUT to the project's gallery (no-op when already listed). */
  addLut: (fileName: string) => void
  /** Removes a LUT from the gallery; photos that use it keep rendering it. */
  removeLut: (fileName: string) => void
  deleteKeywordSet: (id: string) => void

  // Presets (project-scoped per PRD §6.1)
  addPreset: (preset: Preset) => void
  deletePreset: (id: string) => void
  addExportPreset: (preset: ExportPreset) => void
  deleteExportPreset: (id: string) => void

  // Sync edits (PRD FR-PRE-003)
  syncSettings: (fromId: string, toIds: string[], panels?: PanelKey[]) => void
  /** Mobile Library "Copy Edit" / "Paste Edit": snapshot one photo's full settings, apply to any number of others. */
  copyEditSettings: (fromId: string) => void
  pasteEditSettings: (toIds: string[]) => void
  /**
   * Offsets each target's Exposure so it matches the source's metered
   * brightness. `skipped` counts photos whose EXIF lacked shutter/aperture/ISO.
   */
  matchTotalExposures: (fromId: string, toIds: string[]) => { matched: number; skipped: number }

  /** Records which thumbnail generation now exists on disk (regeneration done). */
  setThumbSig: (imageId: string, sig: string) => void

  // Filter / sort / view
  setFilter: (filter: Partial<FilterState>) => void
  resetFilter: () => void
  setSort: (sort: Partial<SortState>) => void
  setView: (view: CatalogView) => void
  setGridThumbSize: (size: ThumbSizeSetting) => void
}

// ---------------------------------------------------------------------------
// Editor slice (TDD §4.2)
// ---------------------------------------------------------------------------

export type ToolType =
  "none" | "crop" | "brush" | "linear" | "radial" | "heal" | "clone" | "redeye" | "guided-upright"

export interface BrushToolSettings {
  size: number // px in screen space
  feather: number // 0..100
  flow: number // 0..100
  erase: boolean
}

export interface EditorSlice {
  /** Image currently open in Develop. */
  editingImageId: string | null
  editSettings: EditSettings
  masks: Mask[]
  activeMaskId: string | null
  activeTool: ToolType
  brushSettings: BrushToolSettings
  showMaskOverlay: boolean
  /**
   * True while a slider in the Masking panel is actively being dragged, so
   * the red overlay steps aside to show the real effect underneath.
   */
  suppressMaskOverlay: boolean
  zoom: number // 0 = fit
  pan: { x: number; y: number }
  /**
   * Normalized visible region of the image (0..1), published by the viewer for
   * the left-panel Navigator. `w`/`h` = 1 means the whole image is in view.
   */
  viewport: { cx: number; cy: number; w: number; h: number }
  beforeAfter: boolean
  /** Bumped whenever settings change so render hooks can subscribe cheaply. */
  renderVersion: number

  openInEditor: (imageId: string) => void
  closeEditor: () => void

  /** Set a value at a dot-path inside EditSettings, e.g. "vignette.amount". */
  setAdjustment: (path: string, value: unknown) => void
  /** Push the current state onto the image's history stack with a label. */
  commitHistory: (label: string) => void
  undo: () => void
  redo: () => void
  jumpToHistory: (index: number) => void
  createSnapshot: (name: string) => void
  restoreSnapshot: (snapshotId: string) => void
  deleteSnapshot: (snapshotId: string) => void
  resetAllSettings: () => void
  resetPanelSettings: (panel: PanelKey) => void
  applyPresetToCurrent: (presetId: string) => void
  applyAutoEnhance: (settings: Partial<EditSettings>) => void

  // Masks
  addMask: (kind: "brush" | "linear" | "radial") => void
  /** Adds a pre-built mask (AI-generated masks arrive fully formed, Phase 3). */
  addMaskObject: (mask: Mask) => void
  updateMask: (id: string, updates: Partial<Mask>) => void
  deleteMask: (id: string) => void
  setActiveMask: (id: string | null) => void
  setMaskAdjustment: (maskId: string, param: string, value: number) => void
  clearMasks: () => void

  // Tools & view
  setActiveTool: (tool: ToolType) => void
  setBrushSettings: (updates: Partial<BrushToolSettings>) => void
  setShowMaskOverlay: (show: boolean) => void
  setSuppressMaskOverlay: (suppress: boolean) => void
  setZoom: (zoom: number) => void
  setPan: (pan: { x: number; y: number }) => void
  setViewport: (viewport: { cx: number; cy: number; w: number; h: number }) => void
  setBeforeAfter: (on: boolean) => void
}

// ---------------------------------------------------------------------------
// UI slice (TDD §4.2)
// ---------------------------------------------------------------------------

export type AppView = "welcome" | "library" | "develop"
export type Theme = "light" | "dark"
/** GPU rendering backend preference (Settings ▸ Performance). */
export type GpuBackend = GpuPreference
export type MobileSheet = "none" | "tools" | "presets" | "export" | "masks"
/** Accent swatches offered by Settings ▸ Appearance (UID §14.4). */
export type AccentColor = "blue" | "violet" | "emerald" | "rose"
export type SettingsSection = "general" | "appearance" | "performance" | "shortcuts" | "storage" | "about"

/** Modal modules (ADR-0020): opened through `ui.openModal(id)`, rendered by app/modals/modal-host.tsx. */
export type ModalId =
  "settings" | "import" | "export" | "diagnostics" | "shortcuts-help" | "enhance" | "preset-sync"

/** What a modal module's `index.ts` exports. */
export interface ModalEntry {
  id: ModalId
  page: import("react").LazyExoticComponent<import("react").ComponentType>
  /** Loads the page chunk ahead of the first open (the modals a project screen used to bundle). */
  preload?: () => Promise<unknown>
  /** Stay mounted after the first open, so closing animates (as when every screen mounted it). */
  keepMounted?: boolean
}

export interface UISlice {
  view: AppView
  theme: Theme
  accentColor: AccentColor
  /** Interface language (SRS-I18-003); persisted, defaults to the browser's first supported language. */
  locale: import("@/shared/i18n").Locale
  /** Seeds the JPEG/WebP quality slider for new exports (UID §14.4). */
  defaultExportQuality: number // 1..100
  /** Composition overlay drawn inside the crop rect (PRD §4.4.7). */
  cropGuide: CropGuide
  /** GPU backend preference: auto-detect (WebGPU when available), or forced. */
  gpuBackend: GpuBackend
  /** Show a system notification when a background export/enhance finishes (opt-in). */
  notifyOnExport: boolean
  /**
   * Auto-Sync (PRD FR-PRE-003): every committed edit lands on the whole
   * selection. Deliberately not persisted — a mode this destructive should
   * never be silently on when you come back to the app.
   */
  autoSync: boolean
  /** Lights out (UID §11.1, key L): dims everything but the photo. */
  lightsOut: boolean
  /** Desktop catalog sidebar expanded (persisted preference). */
  sidebarOpen: boolean
  /** Mobile catalog drawer open — transient, never persisted, starts closed. */
  mobileSidebarOpen: boolean
  panelOpen: boolean
  filmstripVisible: boolean
  mobileBottomSheet: MobileSheet
  importDialogOpen: boolean
  exportDialogOpen: boolean
  settingsOpen: boolean
  settingsSection: SettingsSection
  shortcutsHelpOpen: boolean
  /** "Copy diagnostics" dialog (SRS-FTR-040) — transient, never persisted. */
  diagnosticsOpen: boolean
  presetSyncOpen: boolean
  /** Mobile Develop's "i" info dialog (photo EXIF + histogram) — transient, never persisted. */
  mobilePhotoInfoOpen: boolean
  /** Mobile Library multi-select mode (long-press or the "Select" button) — transient, never persisted. */
  librarySelectionMode: boolean
  /** A new service worker is waiting (SRS-PWA-002) — transient. The update controller applies it; never during editing. */
  updateReady: boolean
  /** The user pressed "Reload" on the update notice. */
  updateApplyRequested: boolean
  /** AI Enhancement dialog (Library + Develop) — transient, never persisted. */
  enhanceDialogOpen: boolean
  /** Image ids the Enhancement dialog acts on (RAW ones are processed). */
  enhanceTargetIds: string[]
  /** Accordion sections open in the adjustment panel. */
  openPanels: string[]
  /** User keyboard remaps over the default shortcut map (FR-SYS-003). */
  shortcutOverrides: ShortcutOverrides
  /** Single-character shortcuts (G, P, 1…9…) fire; off keeps only chords and arrows (WCAG 2.1.4, SRS-CTL-017). */
  singleKeyShortcuts: boolean

  setView: (view: AppView) => void
  setTheme: (theme: Theme) => void
  setAccentColor: (color: AccentColor) => void
  setLocale: (locale: import("@/shared/i18n").Locale) => void
  setDefaultExportQuality: (quality: number) => void
  setCropGuide: (guide: CropGuide) => void
  setGpuBackend: (backend: GpuBackend) => void
  setNotifyOnExport: (on: boolean) => void
  setAutoSync: (on: boolean) => void
  /** Restores every persisted UI preference to its shipped default. */
  resetPreferences: () => void
  toggleLightsOut: () => void
  toggleSidebar: () => void
  setMobileSidebarOpen: (open: boolean) => void
  togglePanel: () => void
  toggleFilmstrip: () => void
  setMobileBottomSheet: (sheet: MobileSheet) => void
  setImportDialogOpen: (open: boolean) => void
  setExportDialogOpen: (open: boolean) => void
  /** Opens the Enhancement dialog targeting the given image ids. */
  openEnhanceDialog: (ids: string[]) => void
  closeEnhanceDialog: () => void
  /** Opening with a section jumps straight to it (e.g. the Welcome About link). */
  setSettingsOpen: (open: boolean, section?: SettingsSection) => void
  setSettingsSection: (section: SettingsSection) => void
  setShortcutsHelpOpen: (open: boolean) => void
  setDiagnosticsOpen: (open: boolean) => void
  /** Preset Sync dialog (Develop filmstrip) — transient, never persisted. */
  setPresetSyncOpen: (open: boolean) => void
  /** Opens a modal module; `section` picks the Settings page, `imageIds` the photos to enhance. */
  openModal: (id: ModalId, opts?: { section?: SettingsSection; imageIds?: string[] }) => void
  closeModal: (id: ModalId) => void
  setMobilePhotoInfoOpen: (open: boolean) => void
  setLibrarySelectionMode: (on: boolean) => void
  setUpdateReady: (ready: boolean) => void
  requestUpdateApply: () => void
  setOpenPanels: (panels: string[]) => void
  /** Remaps (or clears, when binding is null) one shortcut action. */
  setShortcutOverride: (action: ShortcutAction, binding: ShortcutBinding | null) => void
  resetShortcutOverrides: () => void
  setSingleKeyShortcuts: (on: boolean) => void
}

// ---------------------------------------------------------------------------
// Status slice (TDD §4.2)
// ---------------------------------------------------------------------------

export interface Operation {
  id: string
  label: string
  progress: number // 0..100, -1 = indeterminate
  state: "running" | "done" | "error"
  error?: string
  /** The status bar shows a ✕ to cancel this operation (see operation-cancel.ts). */
  cancellable?: boolean
}

export type DbSaveStatus = "idle" | "saving" | "saved" | "error"

export interface StatusSlice {
  operations: Operation[]
  dbSaveStatus: DbSaveStatus

  startOperation: (id: string, label: string) => void
  /** `label` re-labels the running operation (e.g. batch progress with an ETA). */
  updateOperation: (id: string, progress: number, label?: string) => void
  completeOperation: (id: string) => void
  failOperation: (id: string, error: string) => void
  /** Flags a running op so the status bar offers a ✕ (a canceller must be registered). */
  markCancellable: (id: string) => void
  /** Requests cancellation of an op (invokes its registered canceller). */
  cancelOperation: (id: string) => void
  setDbSaveStatus: (status: DbSaveStatus) => void
}

// ---------------------------------------------------------------------------

export interface AppStore {
  catalog: CatalogSlice
  editor: EditorSlice
  ui: UISlice
  status: StatusSlice
}
