/** The tools and view part of the editing session: active tool, brush, overlay, running drags, zoom and pan. */
import { MAX_ZOOM, MIN_ZOOM } from "@/app/config"
import { clamp } from "@/shared/helpers"
import type { EditorSlice, EditorViewSlice } from "../types"

/**
 * Builds the tools and view state and actions of the editor store.
 * @param set - The store's immer setter.
 * @returns The slice.
 */
export const createViewSlice: EditorSlice<EditorViewSlice> = set => ({
  activeTool: "none",
  brushSettings: { size: 80, feather: 50, flow: 100, erase: false },
  showMaskOverlay: true,
  suppressMaskOverlay: false,
  interactions: 0,
  leftDrag: null,
  zoom: 0,
  pan: { x: 0, y: 0 },
  viewport: { cx: 0.5, cy: 0.5, w: 1, h: 1 },
  beforeAfter: false,

  setActiveTool: tool =>
    set(s => {
      s.activeTool = tool
    }),

  setBrushSettings: updates =>
    set(s => {
      Object.assign(s.brushSettings, updates)
    }),

  setShowMaskOverlay: show =>
    set(s => {
      s.showMaskOverlay = show
    }),

  setSuppressMaskOverlay: suppress =>
    set(s => {
      s.suppressMaskOverlay = suppress
    }),

  beginInteraction: () =>
    set(s => {
      s.interactions++
    }),

  endInteraction: () =>
    set(s => {
      if (!s.leftDrag) s.interactions = Math.max(0, s.interactions - 1)
      else if (--s.leftDrag.drags === 0) s.leftDrag = null
    }),

  setZoom: zoom =>
    set(s => {
      s.zoom = zoom === 0 ? 0 : clamp(zoom, MIN_ZOOM, MAX_ZOOM)
    }),

  setPan: pan =>
    set(s => {
      s.pan = pan
    }),

  setViewport: viewport =>
    set(s => {
      s.viewport = viewport
    }),

  setBeforeAfter: on =>
    set(s => {
      s.beforeAfter = on
    })
})
