import type { StateCreator } from "zustand"
import {
  createDefaultEditSettings,
  resetPanel as resetPanelSettings,
  applyPartialSettings,
  PANEL_FIELDS,
  PANEL_LABELS
} from "@/shared/entities/edit-settings"
import type { EditSettings, PanelKey } from "@/shared/entities/edit-settings"
import { createMask } from "@/shared/entities/masks"
import type { Mask } from "@/shared/entities/masks"
import type { HistoryState, ImageRecord } from "@/shared/entities/image-record"
import { BUILT_IN_PRESETS } from "@/shared/entities/preset"
import { HISTORY_LIMIT, MAX_MASKS_PER_IMAGE, MAX_ZOOM, MIN_ZOOM } from "@/shared/config/constants"
import { clamp, deepClone } from "@/engine/util"
import { uuid } from "@/shared/lib/uuid"
import type { AppStore, EditorSlice } from "../types"

type Creator = StateCreator<AppStore, [["zustand/immer", never]], [], EditorSlice>

/**
 * Sets a value at a dot-path inside a draft object.
 * @param target - The draft object.
 * @param path - Dot-separated path, e.g. `vignette.amount`.
 * @param value - The value to set.
 */
function setByPath(target: Record<string, unknown>, path: string, value: unknown): void {
  const keys = path.split(".")
  let obj: Record<string, unknown> = target
  for (const key of keys.slice(0, -1)) {
    const next = obj[key]
    if (typeof next !== "object" || next === null) return
    obj = next as Record<string, unknown>
  }
  obj[keys[keys.length - 1]] = value
}

/**
 * Mirrors current editor state into the catalog record (draft-side).
 * @param s - The draft store state.
 */
function writeBack(s: AppStore): void {
  const id = s.editor.editingImageId
  if (!id) return
  const img = s.catalog.images.find(i => i.id === id)
  if (!img) return
  img.editSettings = deepClone(s.editor.editSettings)
  img.masks = deepClone(s.editor.masks)
  img.processed = true
  img.editedAt = new Date().toISOString()
}

/**
 * Restores settings and masks (undo, redo, snapshots) and triggers a re-render.
 * @param s - The draft store state.
 * @param settings - The develop settings to restore.
 * @param masks - The masks to restore.
 */
function restoreState(s: AppStore, settings: EditSettings, masks: Mask[]): void {
  s.editor.editSettings = deepClone(settings)
  s.editor.masks = deepClone(masks)
  s.editor.renderVersion++
  writeBack(s)
}

/**
 * The catalog record of the photo being edited.
 * @param s - The store state.
 * @returns The record, or undefined when nothing is being edited.
 */
function findRecord(s: AppStore): ImageRecord | undefined {
  const id = s.editor.editingImageId
  return id ? s.catalog.images.find(i => i.id === id) : undefined
}

/**
 * Framing is per-photo: Auto-Sync must never re-crop or re-heal the rest of
 * the selection while you drag a handle on one of them. Explicit Sync can
 * still copy these — it asks first.
 */
const AUTO_SYNC_EXCLUDED: ReadonlySet<PanelKey> = new Set<PanelKey>(["crop", "retouch"])

/**
 * Panels touched since the last commit. Module state rather than store state:
 * it is a scratchpad between two actions, never rendered and never persisted.
 */
const touchedPanels = new Set<PanelKey>()

/**
 * Which panel a `setAdjustment` dot-path belongs to, e.g. "vignette.amount" → effects.
 * @param path - The adjustment's dot-path.
 * @returns The panel, or null for a path outside the panels.
 */
function panelForPath(path: string): PanelKey | null {
  const root = path.split(".")[0]
  for (const [panel, fields] of Object.entries(PANEL_FIELDS) as Array<[PanelKey, string[]]>) {
    if (fields.includes(root)) return panel
  }
  return null
}

/**
 * Auto-Sync (PRD FR-PRE-003 "Real-time application of edits to all selected
 * images"). Runs after the commit's `set()` has closed — `syncSettings` opens
 * its own producer, and nesting one immer draft inside another loses writes.
 *
 * Only the panels actually touched are copied, so nudging Exposure does not
 * also stamp the source's Color Grading onto everything. An edit that arrives
 * without a path (preset, reset, auto-enhance) has nothing to narrow by and
 * syncs the full default set.
 * @param get - Reads the current store state.
 */
function runAutoSync(get: () => AppStore): void {
  const state = get()
  const editingId = state.editor.editingImageId
  if (!state.ui.autoSync || !editingId) return

  const targets = state.catalog.selectedImageIds.filter(id => id !== editingId)
  if (targets.length === 0) return

  if (touchedPanels.size === 0) {
    state.catalog.syncSettings(editingId, targets)
    return
  }
  const panels = [...touchedPanels].filter(p => !AUTO_SYNC_EXCLUDED.has(p))
  if (panels.length > 0) state.catalog.syncSettings(editingId, targets, panels)
}

/**
 * The editor slice: the photo being edited, its settings and masks, history, tools and view state.
 * @param set - Zustand (immer) state setter.
 * @param get - Reads the current store state.
 * @returns The editor slice.
 */
export const createEditorSlice: Creator = (set, get) => ({
  editingImageId: null,
  editSettings: createDefaultEditSettings(),
  masks: [],
  activeMaskId: null,
  activeTool: "none",
  brushSettings: { size: 80, feather: 50, flow: 100, erase: false },
  showMaskOverlay: true,
  suppressMaskOverlay: false,
  zoom: 0,
  pan: { x: 0, y: 0 },
  viewport: { cx: 0.5, cy: 0.5, w: 1, h: 1 },
  beforeAfter: false,
  renderVersion: 0,

  openInEditor: imageId =>
    set(s => {
      const img = s.catalog.images.find(i => i.id === imageId)
      if (!img) return
      s.editor.editingImageId = imageId
      s.editor.editSettings = deepClone(img.editSettings)
      s.editor.masks = deepClone(img.masks)
      s.editor.activeMaskId = null
      s.editor.activeTool = "none"
      s.editor.zoom = 0
      s.editor.pan = { x: 0, y: 0 }
      s.editor.beforeAfter = false
      s.editor.renderVersion++
      s.catalog.activeImageId = imageId
      touchedPanels.clear()
    }),

  closeEditor: () =>
    set(s => {
      s.editor.editingImageId = null
      s.editor.activeTool = "none"
    }),

  setAdjustment: (path, value) => {
    set(s => {
      setByPath(s.editor.editSettings as unknown as Record<string, unknown>, path, value)
      s.editor.renderVersion++
      writeBack(s)
    })
    const panel = panelForPath(path)
    if (panel) touchedPanels.add(panel)
  },

  commitHistory: label => {
    set(s => {
      const img = findRecord(s)
      if (!img) return
      // Truncate redo branch, then push the new state
      img.history = img.history.slice(0, img.historyIndex + 1)
      const entry: HistoryState = {
        id: uuid(),
        label,
        at: new Date().toISOString(),
        settings: deepClone(s.editor.editSettings),
        masks: deepClone(s.editor.masks)
      }
      img.history.push(entry)
      if (img.history.length > HISTORY_LIMIT) {
        img.history = img.history.slice(img.history.length - HISTORY_LIMIT)
      }
      img.historyIndex = img.history.length - 1
    })
    runAutoSync(get)
    touchedPanels.clear()
  },

  undo: () => {
    set(s => {
      const img = findRecord(s)
      if (!img || img.historyIndex < 0) return
      img.historyIndex--
      if (img.historyIndex >= 0) {
        const state = img.history[img.historyIndex]
        restoreState(s, state.settings, state.masks)
      } else {
        restoreState(s, createDefaultEditSettings(), [])
      }
    })
  },

  redo: () => {
    set(s => {
      const img = findRecord(s)
      if (!img || img.historyIndex >= img.history.length - 1) return
      img.historyIndex++
      const state = img.history[img.historyIndex]
      restoreState(s, state.settings, state.masks)
    })
  },

  jumpToHistory: index => {
    set(s => {
      const img = findRecord(s)
      if (!img || index < -1 || index >= img.history.length) return
      img.historyIndex = index
      if (index >= 0) {
        const state = img.history[index]
        restoreState(s, state.settings, state.masks)
      } else {
        restoreState(s, createDefaultEditSettings(), [])
      }
    })
  },

  createSnapshot: name => {
    set(s => {
      const img = findRecord(s)
      if (!img) return
      img.snapshots.push({
        id: uuid(),
        name,
        createdAt: new Date().toISOString(),
        settings: deepClone(s.editor.editSettings),
        masks: deepClone(s.editor.masks)
      })
    })
  },

  restoreSnapshot: snapshotId => {
    const img = findRecord({ ...get() })
    const snap = img?.snapshots.find(sn => sn.id === snapshotId)
    if (!snap) return
    set(s => {
      restoreState(s, snap.settings, snap.masks)
    })
    get().editor.commitHistory(`Restored snapshot "${snap.name}"`)
  },

  deleteSnapshot: snapshotId => {
    set(s => {
      const img = findRecord(s)
      if (!img) return
      img.snapshots = img.snapshots.filter(sn => sn.id !== snapshotId)
    })
  },

  resetAllSettings: () => {
    set(s => {
      restoreState(s, createDefaultEditSettings(), [])
      s.editor.activeMaskId = null
    })
    get().editor.commitHistory("Reset All")
  },

  resetPanelSettings: panel => {
    set(s => {
      s.editor.editSettings = resetPanelSettings(s.editor.editSettings, panel)
      s.editor.renderVersion++
      writeBack(s)
    })
    get().editor.commitHistory(`Reset ${PANEL_LABELS[panel]}`)
  },

  applyPresetToCurrent: presetId => {
    const preset =
      get().catalog.presets.find(p => p.id === presetId) ?? BUILT_IN_PRESETS.find(p => p.id === presetId)
    if (!preset) return
    set(s => {
      s.editor.editSettings = applyPartialSettings(s.editor.editSettings, preset.settings)
      s.editor.renderVersion++
      writeBack(s)
    })
    get().editor.commitHistory(`Applied Preset "${preset.name}"`)
  },

  applyAutoEnhance: settings => {
    set(s => {
      s.editor.editSettings = applyPartialSettings(s.editor.editSettings, settings)
      s.editor.renderVersion++
      writeBack(s)
    })
    get().editor.commitHistory("Auto Enhance")
  },

  addMask: kind => {
    let created = false
    set(s => {
      if (s.editor.masks.length >= MAX_MASKS_PER_IMAGE) return
      const mask = createMask(kind, s.editor.masks, uuid())
      s.editor.masks.push(mask)
      s.editor.activeMaskId = mask.id
      s.editor.activeTool = kind
      s.editor.renderVersion++
      writeBack(s)
      created = true
    })
    if (created) get().editor.commitHistory(`Added ${kind} mask`)
  },

  addMaskObject: mask => {
    let added = false
    set(s => {
      if (s.editor.masks.length >= MAX_MASKS_PER_IMAGE) return
      s.editor.masks.push(deepClone(mask))
      s.editor.activeMaskId = mask.id
      s.editor.renderVersion++
      writeBack(s)
      added = true
    })
    if (added) get().editor.commitHistory(`Added ${mask.name}`)
  },

  updateMask: (id, updates) => {
    set(s => {
      const mask = s.editor.masks.find(m => m.id === id)
      if (!mask) return
      Object.assign(mask, updates)
      s.editor.renderVersion++
      writeBack(s)
    })
  },

  deleteMask: id => {
    set(s => {
      s.editor.masks = s.editor.masks.filter(m => m.id !== id)
      if (s.editor.activeMaskId === id) s.editor.activeMaskId = null
      s.editor.renderVersion++
      writeBack(s)
    })
    get().editor.commitHistory("Deleted mask")
  },

  setActiveMask: id =>
    set(s => {
      s.editor.activeMaskId = id
    }),

  setMaskAdjustment: (maskId, param, value) => {
    set(s => {
      const mask = s.editor.masks.find(m => m.id === maskId)
      if (!mask) return
      ;(mask.adjustments as unknown as Record<string, number>)[param] = value
      s.editor.renderVersion++
      writeBack(s)
    })
  },

  clearMasks: () => {
    set(s => {
      s.editor.masks = []
      s.editor.activeMaskId = null
      s.editor.renderVersion++
      writeBack(s)
    })
    get().editor.commitHistory("Cleared all masks")
  },

  setActiveTool: tool =>
    set(s => {
      s.editor.activeTool = tool
    }),

  setBrushSettings: updates =>
    set(s => {
      Object.assign(s.editor.brushSettings, updates)
    }),

  setShowMaskOverlay: show =>
    set(s => {
      s.editor.showMaskOverlay = show
    }),

  setSuppressMaskOverlay: suppress =>
    set(s => {
      s.editor.suppressMaskOverlay = suppress
    }),

  setZoom: zoom =>
    set(s => {
      s.editor.zoom = zoom === 0 ? 0 : clamp(zoom, MIN_ZOOM, MAX_ZOOM)
    }),

  setPan: pan =>
    set(s => {
      s.editor.pan = pan
    }),

  setViewport: viewport =>
    set(s => {
      s.editor.viewport = viewport
    }),

  setBeforeAfter: on =>
    set(s => {
      s.editor.beforeAfter = on
    })
})
