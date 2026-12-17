import type { EditSettings, PanelKey, PhotoLook } from "@/core/entities/edit-settings"
import type { Mask } from "@/core/entities/masks"
import type { StateCreator } from "zustand/vanilla"

export type ToolType =
  "none" | "crop" | "brush" | "linear" | "radial" | "heal" | "clone" | "redeye" | "guided-upright"

interface BrushToolSettings {
  size: number // px in screen space
  feather: number // 0..100
  flow: number // 0..100
  erase: boolean
}

/** Develop's editing session: the photo open in the editor, its working settings and masks, tools and view. */
export interface EditorState {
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
  /**
   * Number of Develop drags running (slider, curve point, wheel, crop, gizmo). While above 0 the canvas renders a
   * draft; the full render follows when it returns to 0.
   */
  interactions: number
  /**
   * Drags still running when another photo opened, and the photo they began on: their live values and their undo step
   * stay with that photo instead of landing on the one now open.
   */
  leftDrag: { photoId: string | null; drags: number } | null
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
  /**
   * Records the colour match of the edited RAW to its camera preview (ADR-0032), or that none was found. The match is
   * not an edit: no history step, and the photo is not marked as edited. A black-and-white camera preview turns the
   * photo monochrome as one history step.
   */
  applyPhotoMatch: (imageId: string, look: PhotoLook | null) => void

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
  /** A drag starts: one more running interaction. */
  beginInteraction: () => void
  /** A drag ends: one fewer running interaction, never below 0. */
  endInteraction: () => void
  setZoom: (zoom: number) => void
  setPan: (pan: { x: number; y: number }) => void
  setViewport: (viewport: { cx: number; cy: number; w: number; h: number }) => void
  setBeforeAfter: (on: boolean) => void
}

/** A part of the editor store, written against its immer `set`. */
export type EditorSlice<T> = StateCreator<EditorState, [["zustand/immer", never]], [], T>

/** The mask part of the editor store. */
export type EditorMaskSlice = Pick<
  EditorState,
  | "masks"
  | "activeMaskId"
  | "addMask"
  | "addMaskObject"
  | "updateMask"
  | "deleteMask"
  | "setActiveMask"
  | "setMaskAdjustment"
  | "clearMasks"
>

/** The tools and view part of the editor store. */
export type EditorViewSlice = Pick<
  EditorState,
  | "activeTool"
  | "brushSettings"
  | "showMaskOverlay"
  | "suppressMaskOverlay"
  | "interactions"
  | "leftDrag"
  | "zoom"
  | "pan"
  | "viewport"
  | "beforeAfter"
  | "setActiveTool"
  | "setBrushSettings"
  | "setShowMaskOverlay"
  | "setSuppressMaskOverlay"
  | "beginInteraction"
  | "endInteraction"
  | "setZoom"
  | "setPan"
  | "setViewport"
  | "setBeforeAfter"
>
