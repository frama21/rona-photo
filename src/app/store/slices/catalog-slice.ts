import type { StateCreator } from "zustand"
import { extractPanels, applyPartialSettings, PANEL_FIELDS } from "@engine/domain/edit-settings"
import type { PanelKey } from "@engine/domain/edit-settings"
import { uuid } from "@shared/lib/uuid"
import { deepClone } from "@shared/lib/clone"
import { matchedExposure } from "@features/catalog/lib/exposure-match"
import { scheduleProjectSave } from "../db-sync"
import type { AppStore, CatalogSlice, FilterState } from "../types"

export const DEFAULT_FILTER: FilterState = {
  minRating: 0,
  labels: [],
  flags: [],
  search: "",
  fileType: "all",
  collectionId: null,
  smartCollectionId: null,
  hideRejected: false
}

const ALL_SYNC_PANELS: PanelKey[] = (Object.keys(PANEL_FIELDS) as PanelKey[]).filter(
  p => p !== "crop" && p !== "retouch"
)

type Creator = StateCreator<AppStore, [["zustand/immer", never]], [], CatalogSlice>

export const createCatalogSlice: Creator = (set, get) => ({
  projectId: null,
  projectName: "",
  projectMode: "opfs",
  projectSettings: { mode: "opfs", previewResolution: 1920, writeSidecars: true },
  projectCreatedAt: "",
  images: [],
  collections: [],
  smartCollections: [],
  presets: [],
  exportPresets: [],
  keywordSets: [],

  selectedImageIds: [],
  activeImageId: null,
  filter: { ...DEFAULT_FILTER },
  sort: { field: "captureDate", direction: "desc" },
  view: "grid",
  gridThumbSize: "medium",
  thumbSigs: {},

  setProject: db =>
    set(s => {
      s.catalog.projectId = db.id
      s.catalog.projectName = db.name
      s.catalog.projectMode = db.mode
      s.catalog.projectSettings = db.settings
      s.catalog.projectCreatedAt = db.createdAt
      s.catalog.images = db.images
      s.catalog.thumbSigs = db.thumbSigs ?? {}
      s.catalog.collections = db.collections
      s.catalog.smartCollections = db.smartCollections
      s.catalog.presets = db.presets
      s.catalog.exportPresets = db.exportPresets
      s.catalog.keywordSets = db.keywordSets ?? []
      s.catalog.selectedImageIds = []
      s.catalog.activeImageId = db.images[0]?.id ?? null
      s.catalog.filter = { ...DEFAULT_FILTER }
    }),

  updateProjectSettings: updates => {
    set(s => {
      Object.assign(s.catalog.projectSettings, updates)
    })
    scheduleProjectSave()
  },

  closeProject: () =>
    set(s => {
      s.catalog.projectId = null
      s.catalog.projectName = ""
      s.catalog.images = []
      s.catalog.collections = []
      s.catalog.smartCollections = []
      s.catalog.presets = []
      s.catalog.exportPresets = []
      s.catalog.keywordSets = []
      s.catalog.selectedImageIds = []
      s.catalog.activeImageId = null
      s.catalog.thumbSigs = {}
      s.editor.editingImageId = null
    }),

  addImages: records => {
    set(s => {
      s.catalog.images.push(...records)
      if (!s.catalog.activeImageId && records.length > 0) {
        s.catalog.activeImageId = records[0].id
      }
    })
    scheduleProjectSave()
  },

  removeImages: ids => {
    set(s => {
      const idSet = new Set(ids)
      s.catalog.images = s.catalog.images.filter(img => !idSet.has(img.id))
      s.catalog.selectedImageIds = s.catalog.selectedImageIds.filter(id => !idSet.has(id))
      for (const collection of s.catalog.collections) {
        collection.imageIds = collection.imageIds.filter(id => !idSet.has(id))
      }
      if (s.catalog.activeImageId && idSet.has(s.catalog.activeImageId)) {
        s.catalog.activeImageId = s.catalog.images[0]?.id ?? null
      }
      if (s.editor.editingImageId && idSet.has(s.editor.editingImageId)) {
        s.editor.editingImageId = null
      }
      for (const id of ids) delete s.catalog.thumbSigs[id]
    })
    scheduleProjectSave()
  },

  setThumbSig: (imageId, sig) => {
    if (get().catalog.thumbSigs[imageId] === sig) return
    set(s => {
      // A primitive write into the map; components read `thumbSigs[id]`, a
      // primitive selector, so only the one affected cell re-resolves.
      s.catalog.thumbSigs[imageId] = sig
    })
    // Debounced — a burst of regenerations collapses into one save.
    scheduleProjectSave()
  },

  updateImage: (id, updates) => {
    set(s => {
      const img = s.catalog.images.find(i => i.id === id)
      if (img) Object.assign(img, updates)
    })
    scheduleProjectSave()
  },

  selectImage: id =>
    set(s => {
      s.catalog.selectedImageIds = [id]
      s.catalog.activeImageId = id
    }),

  setActiveImage: id =>
    set(s => {
      s.catalog.activeImageId = id
      if (id && !s.catalog.selectedImageIds.includes(id)) {
        s.catalog.selectedImageIds = [id]
      }
    }),

  toggleSelection: id =>
    set(s => {
      const idx = s.catalog.selectedImageIds.indexOf(id)
      if (idx >= 0) s.catalog.selectedImageIds.splice(idx, 1)
      else s.catalog.selectedImageIds.push(id)
      s.catalog.activeImageId = id
    }),

  rangeSelectTo: (id, visibleIds) =>
    set(s => {
      const anchor = s.catalog.activeImageId ?? visibleIds[0]
      const from = visibleIds.indexOf(anchor)
      const to = visibleIds.indexOf(id)
      if (from < 0 || to < 0) return
      const [lo, hi] = from <= to ? [from, to] : [to, from]
      const range = visibleIds.slice(lo, hi + 1)
      const merged = new Set([...s.catalog.selectedImageIds, ...range])
      s.catalog.selectedImageIds = [...merged]
    }),

  selectAll: visibleIds =>
    set(s => {
      s.catalog.selectedImageIds = [...visibleIds]
    }),

  clearSelection: () =>
    set(s => {
      s.catalog.selectedImageIds = []
    }),

  setRating: (ids, rating) => {
    set(s => {
      for (const img of s.catalog.images) {
        if (ids.includes(img.id)) img.rating = rating
      }
    })
    scheduleProjectSave()
  },

  setColorLabel: (ids, label) => {
    set(s => {
      for (const img of s.catalog.images) {
        if (ids.includes(img.id)) img.colorLabel = label
      }
    })
    scheduleProjectSave()
  },

  setFlag: (ids, flag) => {
    set(s => {
      for (const img of s.catalog.images) {
        if (ids.includes(img.id)) img.flag = flag
      }
    })
    scheduleProjectSave()
  },

  addKeywords: (ids, keywords) => {
    set(s => {
      for (const img of s.catalog.images) {
        if (!ids.includes(img.id)) continue
        for (const kw of keywords) {
          const trimmed = kw.trim()
          if (trimmed && !img.keywords.includes(trimmed)) img.keywords.push(trimmed)
        }
      }
    })
    scheduleProjectSave()
  },

  removeKeyword: (ids, keyword) => {
    set(s => {
      for (const img of s.catalog.images) {
        if (!ids.includes(img.id)) continue
        img.keywords = img.keywords.filter(k => k !== keyword)
      }
    })
    scheduleProjectSave()
  },

  createCollection: name => {
    const id = uuid()
    set(s => {
      s.catalog.collections.push({
        id,
        name,
        imageIds: [],
        createdAt: new Date().toISOString()
      })
    })
    scheduleProjectSave()
    return id
  },

  renameCollection: (id, name) => {
    set(s => {
      const c = s.catalog.collections.find(c => c.id === id)
      if (c) c.name = name
    })
    scheduleProjectSave()
  },

  deleteCollection: id => {
    set(s => {
      s.catalog.collections = s.catalog.collections.filter(c => c.id !== id)
      if (s.catalog.filter.collectionId === id) s.catalog.filter.collectionId = null
    })
    scheduleProjectSave()
  },

  addToCollection: (imageIds, collectionId) => {
    set(s => {
      const c = s.catalog.collections.find(c => c.id === collectionId)
      if (!c) return
      for (const id of imageIds) {
        if (!c.imageIds.includes(id)) c.imageIds.push(id)
      }
    })
    scheduleProjectSave()
  },

  removeFromCollection: (imageIds, collectionId) => {
    set(s => {
      const c = s.catalog.collections.find(c => c.id === collectionId)
      if (!c) return
      c.imageIds = c.imageIds.filter(id => !imageIds.includes(id))
    })
    scheduleProjectSave()
  },

  reorderInCollection: (collectionId, dragId, targetId) => {
    set(s => {
      const c = s.catalog.collections.find(c => c.id === collectionId)
      if (!c) return
      const from = c.imageIds.indexOf(dragId)
      const to = c.imageIds.indexOf(targetId)
      if (from < 0 || to < 0 || from === to) return
      c.imageIds.splice(from, 1)
      c.imageIds.splice(to, 0, dragId)
    })
    scheduleProjectSave()
  },

  reorderCollections: orderedIds => {
    set(s => {
      const byId = new Map(s.catalog.collections.map(c => [c.id, c]))
      const next = orderedIds.map(id => byId.get(id)).filter((c): c is NonNullable<typeof c> => !!c)
      // Any collection missing from orderedIds (shouldn't happen) is appended.
      for (const c of s.catalog.collections) if (!orderedIds.includes(c.id)) next.push(c)
      s.catalog.collections = next
    })
    scheduleProjectSave()
  },

  createSmartCollection: sc => {
    set(s => {
      s.catalog.smartCollections.push(sc)
    })
    scheduleProjectSave()
  },

  deleteSmartCollection: id => {
    set(s => {
      s.catalog.smartCollections = s.catalog.smartCollections.filter(c => c.id !== id)
      if (s.catalog.filter.smartCollectionId === id) s.catalog.filter.smartCollectionId = null
    })
    scheduleProjectSave()
  },

  reorderSmartCollections: orderedIds => {
    set(s => {
      const byId = new Map(s.catalog.smartCollections.map(c => [c.id, c]))
      const next = orderedIds.map(id => byId.get(id)).filter((c): c is NonNullable<typeof c> => !!c)
      for (const c of s.catalog.smartCollections) if (!orderedIds.includes(c.id)) next.push(c)
      s.catalog.smartCollections = next
    })
    scheduleProjectSave()
  },

  createKeywordSet: (name, keywords) => {
    const id = uuid()
    set(s => {
      s.catalog.keywordSets.push({ id, name, keywords: [...new Set(keywords.map(k => k.trim()).filter(Boolean))] })
    })
    scheduleProjectSave()
    return id
  },

  updateKeywordSet: (id, updates) => {
    set(s => {
      const target = s.catalog.keywordSets.find(k => k.id === id)
      if (!target) return
      if (updates.name !== undefined) target.name = updates.name
      if (updates.keywords !== undefined) {
        target.keywords = [...new Set(updates.keywords.map(k => k.trim()).filter(Boolean))]
      }
    })
    scheduleProjectSave()
  },

  deleteKeywordSet: id => {
    set(s => {
      s.catalog.keywordSets = s.catalog.keywordSets.filter(k => k.id !== id)
    })
    scheduleProjectSave()
  },

  addPreset: preset => {
    set(s => {
      s.catalog.presets.push(preset)
    })
    scheduleProjectSave()
  },

  deletePreset: id => {
    set(s => {
      s.catalog.presets = s.catalog.presets.filter(p => p.id !== id)
    })
    scheduleProjectSave()
  },

  addExportPreset: preset => {
    set(s => {
      s.catalog.exportPresets.push(preset)
    })
    scheduleProjectSave()
  },

  deleteExportPreset: id => {
    set(s => {
      s.catalog.exportPresets = s.catalog.exportPresets.filter(p => p.id !== id)
    })
    scheduleProjectSave()
  },

  matchTotalExposures: (fromId, toIds) => {
    const source = get().catalog.images.find(i => i.id === fromId)
    if (!source) return { matched: 0, skipped: 0 }

    const reference = { exif: source.exif, exposure: source.editSettings.exposure }
    const now = new Date().toISOString()
    let matched = 0
    let skipped = 0

    set(s => {
      for (const img of s.catalog.images) {
        if (!toIds.includes(img.id) || img.id === fromId) continue
        const exposure = matchedExposure(reference, { exif: img.exif })
        if (exposure === null) {
          skipped++
          continue
        }
        img.editSettings.exposure = exposure
        img.processed = true
        img.editedAt = now
        matched++
      }
      // Keep the open editor honest if it was one of the targets.
      if (s.editor.editingImageId && toIds.includes(s.editor.editingImageId)) {
        const img = s.catalog.images.find(i => i.id === s.editor.editingImageId)
        if (img) {
          s.editor.editSettings.exposure = img.editSettings.exposure
          s.editor.renderVersion++
        }
      }
    })
    scheduleProjectSave()
    return { matched, skipped }
  },

  syncSettings: (fromId, toIds, panels) => {
    const source = get().catalog.images.find(i => i.id === fromId)
    if (!source) return
    const partial = extractPanels(source.editSettings, panels ?? ALL_SYNC_PANELS)
    const now = new Date().toISOString()
    set(s => {
      for (const img of s.catalog.images) {
        if (!toIds.includes(img.id) || img.id === fromId) continue
        img.editSettings = applyPartialSettings(img.editSettings, partial)
        img.processed = true
        img.editedAt = now
      }
      // If the currently edited image was a sync target, refresh the editor copy
      if (s.editor.editingImageId && toIds.includes(s.editor.editingImageId)) {
        const img = s.catalog.images.find(i => i.id === s.editor.editingImageId)
        if (img) {
          s.editor.editSettings = deepClone(img.editSettings)
          s.editor.renderVersion++
        }
      }
    })
    scheduleProjectSave()
  },

  setFilter: filter =>
    set(s => {
      Object.assign(s.catalog.filter, filter)
    }),

  resetFilter: () =>
    set(s => {
      s.catalog.filter = { ...DEFAULT_FILTER }
    }),

  setSort: sort =>
    set(s => {
      Object.assign(s.catalog.sort, sort)
    }),

  setView: view =>
    set(s => {
      s.catalog.view = view
    }),

  setGridThumbSize: size =>
    set(s => {
      s.catalog.gridThumbSize = size
    })
})
