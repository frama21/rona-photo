import type { GpuPreference } from "@/core/render"
import type { CropGuide, EditSettings, PanelKey } from "@/core/entities/edit-settings"
import type { ShortcutAction, ShortcutBinding, ShortcutOverrides } from "@/app/config"
import type { CatalogStatus } from "@/core/entities/catalog"
import type { ColorLabel, Flag, ImageRecord, LabelFilter, Rating } from "@/core/entities/image-record"
import type { ExportPreset, Preset } from "@/core/entities/preset"
import type {
  Collection,
  KeywordSet,
  ProjectMode,
  ProjectSettings,
  SmartCollection
} from "@/core/entities/project-db"

// ---------------------------------------------------------------------------
// Catalog slice (TDD §4.2)
// ---------------------------------------------------------------------------

export type CatalogView = "grid" | "loupe" | "compare" | "survey"
/** The shared catalog as read: `none` when the project has no `.creative-suite.json`. */
export type SharedCatalogStatus = "none" | CatalogStatus

export type SortField = "captureDate" | "importDate" | "fileName" | "rating" | "editTime" | "custom"
export type SortDirection = "asc" | "desc"
export type ThumbSizeSetting = "small" | "medium" | "large"

export interface FilterState {
  minRating: number
  /** Label filter: presets, "none", and "custom" for any hex colour. */
  labels: LabelFilter[]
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

/** What "Remove from catalog" dropped, kept to undo it (one level, transient; see `helpers/removal.helper.ts`). */
export interface RemovalSnapshot {
  projectId: string | null
  images: { record: ImageRecord; index: number }[]
  memberships: { collectionId: string; ids: { id: string; index: number }[] }[]
  thumbSigs: Record<string, string>
}

export interface CatalogSlice {
  projectId: string | null
  projectName: string
  /** Renames the open project (trimmed; ignored when empty or read-only). Persistence saves it like any edit. */
  renameProject: (name: string) => void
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
  /** Photos no copy of which could be read from a damaged database (it then opens read-only). */
  photosMissing: number
  /** The shared catalog `.creative-suite.json`: `readonly`/`corrupt` is shown but never written (ADR-0045). */
  catalogStatus: SharedCatalogStatus

  selectedImageIds: string[]
  activeImageId: string | null
  filter: FilterState
  sort: SortState
  view: CatalogView
  /** Full settings snapshot from the last "Copy Edit" (mobile Library) — transient, never persisted. */
  copiedEditSettings: EditSettings | null
  /** The last batch edit: when it ran and its targets as they were before it (sync, paste, match) — one level, transient. */
  lastBatch: { label: string; at: string; before: ImageRecord[] } | null
  /** The last "Remove from catalog", so Undo can bring the photos back — one level, transient. */
  lastRemoval: RemovalSnapshot | null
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
    photosMissing?: number
    catalogStatus?: "none" | "valid" | "readonly" | "corrupt"
  }) => void
  setCatalogStatus: (status: "none" | "valid" | "readonly" | "corrupt") => void
  closeProject: () => void

  // Images
  /** Adds photos to the project they were made for; false (and nothing added) when another one is open by now. */
  addImages: (records: ImageRecord[], projectId: string) => boolean
  /** `undoable` keeps what was removed for `restoreRemoved` (Remove from catalog); deleting from disk is never undoable. */
  removeImages: (ids: string[], opts?: { undoable?: boolean }) => void
  /** Puts the last undoable removal back; returns how many photos came back. */
  restoreRemoved: () => number
  updateImage: (id: string, updates: Partial<ImageRecord>) => void

  // Selection
  selectImage: (id: string) => void
  /** Makes a photo active without touching the selection (opening it in Develop, deep links). */
  focusImage: (id: string) => void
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
  /**
   * Takes the last batch edit back: settings, masks and history of its targets. A target edited again since is left
   * alone and counted as `skipped`; ratings and other marks are never touched.
   */
  undoLastBatch: () => { undone: number; skipped: number }
  /** Mobile Library "Copy Edit" / "Paste Edit": snapshot one photo's full settings, apply to any number of others. */
  copyEditSettings: (fromId: string) => void
  pasteEditSettings: (toIds: string[]) => void
  /**
   * Offsets each target's Exposure so it matches the source's metered
   * brightness. `skipped` counts photos whose EXIF lacked shutter/aperture/ISO.
   */
  matchTotalExposures: (fromId: string, toIds: string[]) => { matched: number; skipped: number }

  /**
   * One edit applied to many photos as a single undoable batch (the MCP bridge: apply a preset, adjust, reset). `build`
   * gets each target and returns its new settings (and masks, when they change); every target gets a history step.
   * Returns how many photos changed.
   */
  editBatch: (
    ids: string[],
    label: string,
    build: (img: ImageRecord) => { settings: EditSettings; masks?: ImageRecord["masks"] }
  ) => number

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
// UI slice (TDD §4.2)
// ---------------------------------------------------------------------------

export type AppView = "welcome" | "library" | "develop"
export type Theme = "light" | "dark"
/** GPU rendering backend preference (Settings ▸ Performance). */
export type GpuBackend = GpuPreference
/** Accent swatches offered by Settings ▸ Appearance (UID §14.4). */
export type AccentColor = "ember" | "teal" | "blue"
export type SettingsSection =
  "appearance" | "shortcuts" | "performance" | "storage" | "mcp" | "changelog" | "about"

/** Modal modules (ADR-0020): opened through `ui.openModal(id)`, rendered by app/modals/modal-host.tsx. */
export type ModalId =
  | "settings"
  | "import"
  | "export"
  | "diagnostics"
  | "shortcuts-help"
  | "enhance"
  | "preset-sync"
  | "suite-workflow"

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
  panelOpen: boolean
  /** 1024–1079 px: the right panel floats over the canvas while this is on (transient, never persisted). */
  rightPanelFloating: boolean
  filmstripVisible: boolean
  importDialogOpen: boolean
  exportDialogOpen: boolean
  settingsOpen: boolean
  settingsSection: SettingsSection
  shortcutsHelpOpen: boolean
  /** "Copy diagnostics" dialog (SRS-FTR-040) — transient, never persisted. */
  diagnosticsOpen: boolean
  presetSyncOpen: boolean
  /** "Suite workflow" dialog (Help menu) — transient. */
  suiteWorkflowOpen: boolean
  /** Mobile Develop's "i" info dialog (photo EXIF + histogram) — transient, never persisted. */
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
  /** Settings ▸ Appearance ▸ Reduce animations: removes movement and scaling, fades stay. The OS preference is not read (ADR-0038). */
  reduceMotion: boolean
  /** The shortcut legend under the work area (fine pointers only; the legend is hidden on touch). */
  showShortcutHints: boolean
  /** Mobile Develop: the small histogram over the photo, top-left (toggled in the Info dialog). */
  mobileHistogram: boolean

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
  toggleRightPanelFloating: () => void
  setRightPanelFloating: (open: boolean) => void
  toggleLightsOut: () => void
  toggleSidebar: () => void
  togglePanel: () => void
  toggleFilmstrip: () => void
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
  setUpdateReady: (ready: boolean) => void
  requestUpdateApply: () => void
  setOpenPanels: (panels: string[]) => void
  /** Remaps (or clears, when binding is null) one shortcut action. */
  setShortcutOverride: (action: ShortcutAction, binding: ShortcutBinding | null) => void
  resetShortcutOverrides: () => void
  setSingleKeyShortcuts: (on: boolean) => void
  setReduceMotion: (on: boolean) => void
  setShowShortcutHints: (on: boolean) => void
  setMobileHistogram: (on: boolean) => void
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
  /** A second line saying what is happening now or why (the current photo, what the step is for). */
  detail?: string
  /** The named stages of the job (translated), shown as a checklist; `stepIndex` is the one running. */
  steps?: string[]
  stepIndex?: number
  /** Runs quietly behind the app: it never holds back thumbnails or other background work. */
  background?: boolean
}

export type DbSaveStatus = "idle" | "saving" | "saved" | "error"

export interface StatusSlice {
  operations: Operation[]
  dbSaveStatus: DbSaveStatus
  /** The folder's `.rona-db.json` changed outside RONA while this tab has unsaved changes (the "changed outside" banner). */
  externalDbChange: boolean

  startOperation: (id: string, label: string) => void
  /** `label` re-labels the running operation (e.g. batch progress with an ETA); `detail` is its second line. */
  updateOperation: (id: string, progress: number, label?: string, detail?: string) => void
  completeOperation: (id: string) => void
  failOperation: (id: string, error: string) => void
  /** Removes an operation from the list (a failed one the user has read). */
  dismissOperation: (id: string) => void
  /** Changes fields of a running operation (its stage, detail, label). */
  patchOperation: (id: string, patch: Partial<Omit<Operation, "id">>) => void
  /** Flags a running op so the status bar offers a ✕ (a canceller must be registered). */
  markCancellable: (id: string) => void
  /** Requests cancellation of an op (invokes its registered canceller). */
  cancelOperation: (id: string) => void
  setDbSaveStatus: (status: DbSaveStatus) => void
  setExternalDbChange: (changed: boolean) => void
}

// ---------------------------------------------------------------------------
// MCP slice: the loopback bridge to an AI agent (ADR-0047)
// ---------------------------------------------------------------------------

/** Settings > MCP status: off, waiting for the MCP server, connected, or another tab holds the bridge. */
export type McpBridgeStatus = "off" | "waiting" | "connected" | "another-tab"

export interface McpSlice {
  /** Opt-in, off by default; persisted per origin. While off the app opens no connection at all. */
  enabled: boolean
  /** The MCP server's WebSocket port on 127.0.0.1 (1024-65535). */
  port: number
  status: McpBridgeStatus
  setEnabled: (on: boolean) => void
  setPort: (port: number) => void
  setStatus: (status: McpBridgeStatus) => void
}

// ---------------------------------------------------------------------------

export interface AppStore {
  catalog: CatalogSlice
  ui: UISlice
  status: StatusSlice
  mcp: McpSlice
}
