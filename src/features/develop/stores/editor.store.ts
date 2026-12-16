/**
 * Develop's editing session (ADR-0021: owned by the develop module, not app/stores). Never persisted: the durable
 * copy of every edit is the photo's record in the global catalog, which this store writes back on each change
 * (`updateRecord`), including the per-photo history and snapshots.
 */
import { create } from "zustand"
import { immer } from "zustand/middleware/immer"
import {
  createDefaultEditSettings,
  resetPanel as resetPanelSettings,
  applyPartialSettings,
  keepPhotoMatch,
  PANEL_LABELS
} from "@/shared/entities/edit-settings"
import { applyPhotoLookToRecord } from "@/shared/services/catalog"
import type { EditSettings, PanelKey } from "@/shared/entities/edit-settings"
import { createMask } from "@/shared/entities/masks"
import type { Mask } from "@/shared/entities/masks"
import type { HistoryState, ImageRecord } from "@/shared/entities/image-record"
import { BUILT_IN_PRESETS } from "@/shared/entities/preset"
import { HISTORY_LIMIT, MAX_MASKS_PER_IMAGE, MAX_ZOOM, MIN_ZOOM } from "@/app/config"
import { useAppStore } from "@/app/stores"
import { pushHistory } from "@/app/stores/helpers"
import { clamp, deepClone } from "@/core/helpers"
import { uuid } from "@/shared/helpers"
import { AUTO_SYNC_EXCLUDED } from "../constants"
import { panelForPath, setByPath } from "../helpers/editor.helpers"
import type { EditorState } from "../types"
import { showAction } from "@/shared/components/ActionHud"
import { t } from "@/shared/i18n"
import { historyLabelText } from "../helpers/history-label.helpers"

/**
 * Panels touched since the last commit. Module state rather than store state:
 * it is a scratchpad between two actions, never rendered and never persisted.
 */
const touchedPanels = new Set<PanelKey>()

export const useEditorStore = create<EditorState>()(
  immer((set, get) => {
    /**
     * The catalog record of the photo being edited.
     * @returns The record, or undefined when nothing is being edited.
     */
    const editingRecord = (): ImageRecord | undefined => {
      const id = get().editingImageId
      return id ? useAppStore.getState().catalog.images.find(i => i.id === id) : undefined
    }

    /**
     * Changes a photo's record in the global catalog.
     * @param change - Mutates the record draft.
     * @param id - The photo; the edited one by default.
     */
    const updateRecord = (change: (img: ImageRecord) => void, id = get().editingImageId): void => {
      if (!id) return
      useAppStore.setState(a => {
        const img = a.catalog.images.find(i => i.id === id)
        if (img) change(img)
      })
    }

    /** Mirrors the working settings and masks into the catalog record. */
    const writeBack = (): void => {
      const { editSettings, masks } = get()
      updateRecord(img => {
        img.editSettings = deepClone(editSettings)
        img.masks = deepClone(masks)
        img.processed = true
        img.editedAt = new Date().toISOString()
      })
    }

    /**
     * Restores settings and masks (undo, redo, snapshots, Reset All) and triggers a re-render. The photo's colour match
     * (ADR-0032) is its camera look, not an edit: it is kept whatever state is restored.
     * @param settings - The develop settings to restore.
     * @param masks - The masks to restore.
     */
    const restoreState = (settings: EditSettings, masks: Mask[]): void => {
      const restored = keepPhotoMatch(deepClone(settings), get().editSettings)
      set(s => {
        s.editSettings = restored
        s.masks = deepClone(masks)
        s.renderVersion++
      })
      writeBack()
    }

    /**
     * Auto-Sync (PRD FR-PRE-003 "Real-time application of edits to all selected
     * images"). Only the panels actually touched are copied, so nudging Exposure does not
     * also stamp the source's Color Grading onto everything. An edit that arrives
     * without a path (preset, reset, auto-enhance) has nothing to narrow by and
     * syncs the full default set.
     */
    const runAutoSync = (): void => {
      const editingId = get().editingImageId
      if (!useAppStore.getState().ui.autoSync || !editingId) return
      const catalog = useAppStore.getState().catalog
      const targets = catalog.selectedImageIds.filter(id => id !== editingId)
      if (targets.length === 0) return
      if (touchedPanels.size === 0) {
        catalog.syncSettings(editingId, targets)
        return
      }
      const panels = [...touchedPanels].filter(p => !AUTO_SYNC_EXCLUDED.has(p))
      if (panels.length > 0) catalog.syncSettings(editingId, targets, panels)
    }

    /**
     * Jumps the edited photo's history to an index (-1 = before the first edit) and restores that state.
     * @param index - The history index.
     */
    const goToHistory = (index: number): void => {
      const img = editingRecord()
      if (!img || index < -1 || index >= img.history.length) return
      const entry = index >= 0 ? img.history[index] : null
      restoreState(entry ? entry.settings : createDefaultEditSettings(), entry ? entry.masks : [])
      // Last: the journal notes a finished edit by its place in the history, with the settings as they are by then.
      updateRecord(r => {
        r.historyIndex = index
      })
    }

    return {
      editingImageId: null,
      editSettings: createDefaultEditSettings(),
      masks: [],
      activeMaskId: null,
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
      renderVersion: 0,

      openInEditor: imageId => {
        const img = useAppStore.getState().catalog.images.find(i => i.id === imageId)
        if (!img) return
        set(s => {
          if (s.editingImageId !== imageId) {
            if (s.interactions > 0)
              s.leftDrag = {
                photoId: s.leftDrag ? s.leftDrag.photoId : s.editingImageId,
                drags: s.interactions + (s.leftDrag?.drags ?? 0)
              }
            s.interactions = 0
          }
          s.editingImageId = imageId
          s.editSettings = deepClone(img.editSettings)
          s.masks = deepClone(img.masks)
          s.activeMaskId = null
          s.activeTool = "none"
          s.zoom = 0
          s.pan = { x: 0, y: 0 }
          s.beforeAfter = false
          s.renderVersion++
        })
        useAppStore.setState(a => {
          a.catalog.activeImageId = imageId
        })
        touchedPanels.clear()
      },

      closeEditor: () =>
        set(s => {
          s.editingImageId = null
          s.interactions = 0
          s.activeTool = "none"
        }),

      applyPhotoMatch: (imageId, look) => {
        if (get().editingImageId !== imageId) return
        // The record is changed directly, not through `writeBack`: the match is not an edit (no "processed", no edit
        // date). A black-and-white camera preview is, and gets its own history step (`applyPhotoLookToRecord`).
        let changed = false
        updateRecord(img => {
          changed = applyPhotoLookToRecord(img, look)
        })
        const record = editingRecord()
        if (!changed || !look || !record) return
        // Mirror what the record took (a refit does not turn a photo the user took back to colour monochrome again).
        set(s => {
          if (look.match) s.editSettings.cameraProfile.match = look.match
          s.editSettings.monochrome = record.editSettings.monochrome
          s.renderVersion++
        })
      },

      setAdjustment: (path, value) => {
        const { leftDrag } = get()
        if (leftDrag) {
          updateRecord(img => {
            setByPath(img.editSettings as unknown as Record<string, unknown>, path, value)
            img.editedAt = new Date().toISOString()
          }, leftDrag.photoId)
          return
        }
        set(s => {
          setByPath(s.editSettings as unknown as Record<string, unknown>, path, value)
          s.renderVersion++
        })
        writeBack()
        const panel = panelForPath(path)
        if (panel) touchedPanels.add(panel)
      },

      commitHistory: label => {
        const { editSettings, masks, leftDrag } = get()
        if (leftDrag) {
          updateRecord(img => pushHistory(img, label), leftDrag.photoId)
          return
        }
        updateRecord(img => {
          // Truncate redo branch, then push the new state
          img.history = img.history.slice(0, img.historyIndex + 1)
          const entry: HistoryState = {
            id: uuid(),
            label,
            at: new Date().toISOString(),
            settings: deepClone(editSettings),
            masks: deepClone(masks)
          }
          img.history.push(entry)
          if (img.history.length > HISTORY_LIMIT) {
            img.history = img.history.slice(img.history.length - HISTORY_LIMIT)
          }
          img.historyIndex = img.history.length - 1
        })
        runAutoSync()
        touchedPanels.clear()
      },

      undo: () => {
        const img = editingRecord()
        if (!img || img.historyIndex < 0) return
        const label = img.history[img.historyIndex]?.label
        goToHistory(img.historyIndex - 1)
        // The only place all three undo sources (key, navbar, History panel) pass through: say what was undone.
        if (label) showAction(t("develop.history.undid", { label: historyLabelText(t, label) }))
      },

      redo: () => {
        const img = editingRecord()
        if (!img || img.historyIndex >= img.history.length - 1) return
        const label = img.history[img.historyIndex + 1]?.label
        goToHistory(img.historyIndex + 1)
        if (label) showAction(t("develop.history.redid", { label: historyLabelText(t, label) }))
      },

      jumpToHistory: index => goToHistory(index),

      createSnapshot: name => {
        const { editSettings, masks } = get()
        updateRecord(img => {
          img.snapshots.push({
            id: uuid(),
            name,
            createdAt: new Date().toISOString(),
            settings: deepClone(editSettings),
            masks: deepClone(masks)
          })
        })
      },

      restoreSnapshot: snapshotId => {
        const snap = editingRecord()?.snapshots.find(sn => sn.id === snapshotId)
        if (!snap) return
        restoreState(snap.settings, snap.masks)
        get().commitHistory(`Restored snapshot "${snap.name}"`)
      },

      deleteSnapshot: snapshotId => {
        updateRecord(img => {
          img.snapshots = img.snapshots.filter(sn => sn.id !== snapshotId)
        })
      },

      resetAllSettings: () => {
        restoreState(createDefaultEditSettings(), [])
        set(s => {
          s.activeMaskId = null
        })
        get().commitHistory("Reset All")
      },

      resetPanelSettings: panel => {
        set(s => {
          s.editSettings = resetPanelSettings(s.editSettings, panel)
          s.renderVersion++
        })
        writeBack()
        get().commitHistory(`Reset ${PANEL_LABELS[panel]}`)
      },

      applyPresetToCurrent: presetId => {
        const preset =
          useAppStore.getState().catalog.presets.find(p => p.id === presetId) ??
          BUILT_IN_PRESETS.find(p => p.id === presetId)
        if (!preset) return
        set(s => {
          s.editSettings = applyPartialSettings(s.editSettings, preset.settings)
          s.renderVersion++
        })
        writeBack()
        get().commitHistory(`Applied Preset "${preset.name}"`)
        showAction(t("develop.presets.applied", { name: preset.name }))
      },

      applyAutoEnhance: settings => {
        set(s => {
          s.editSettings = applyPartialSettings(s.editSettings, settings)
          s.renderVersion++
        })
        writeBack()
        get().commitHistory("Auto Enhance")
      },

      addMask: kind => {
        if (get().masks.length >= MAX_MASKS_PER_IMAGE) return
        set(s => {
          const mask = createMask(kind, s.masks, uuid())
          s.masks.push(mask)
          s.activeMaskId = mask.id
          s.activeTool = kind
          s.renderVersion++
        })
        writeBack()
        get().commitHistory(`Added ${kind} mask`)
      },

      addMaskObject: mask => {
        if (get().masks.length >= MAX_MASKS_PER_IMAGE) return
        set(s => {
          s.masks.push(deepClone(mask))
          s.activeMaskId = mask.id
          s.renderVersion++
        })
        writeBack()
        get().commitHistory(`Added ${mask.name}`)
      },

      updateMask: (id, updates) => {
        if (!get().masks.some(m => m.id === id)) return
        set(s => {
          const mask = s.masks.find(m => m.id === id)
          if (mask) Object.assign(mask, updates)
          s.renderVersion++
        })
        writeBack()
      },

      deleteMask: id => {
        set(s => {
          s.masks = s.masks.filter(m => m.id !== id)
          if (s.activeMaskId === id) s.activeMaskId = null
          s.renderVersion++
        })
        writeBack()
        get().commitHistory("Deleted mask")
      },

      setActiveMask: id =>
        set(s => {
          s.activeMaskId = id
        }),

      setMaskAdjustment: (maskId, param, value) => {
        if (!get().masks.some(m => m.id === maskId)) return
        set(s => {
          const mask = s.masks.find(m => m.id === maskId)
          if (mask) (mask.adjustments as unknown as Record<string, number>)[param] = value
          s.renderVersion++
        })
        writeBack()
      },

      clearMasks: () => {
        set(s => {
          s.masks = []
          s.activeMaskId = null
          s.renderVersion++
        })
        writeBack()
        get().commitHistory("Cleared all masks")
      },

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
    }
  })
)
