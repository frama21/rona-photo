import { DEFAULT_FILTER } from "./catalog/constants"
import { emit } from "@/shared/events"
import { captureRemoval, restoreRemoval } from "./helpers"
import type { CatalogPart } from "./types"

/**
 * Project lifecycle, images and thumbnail signatures.
 * @param set - Zustand (immer) state setter.
 * @param get - Reads the current store state.
 * @returns The project state and actions.
 */
export const createProjectPart: CatalogPart<
  | "projectId"
  | "projectName"
  | "renameProject"
  | "projectMode"
  | "projectSettings"
  | "projectCreatedAt"
  | "images"
  | "collections"
  | "smartCollections"
  | "presets"
  | "exportPresets"
  | "keywordSets"
  | "luts"
  | "addLut"
  | "removeLut"
  | "readOnly"
  | "photosMissing"
  | "catalogStatus"
  | "setCatalogStatus"
  | "thumbSigs"
  | "setProject"
  | "updateProjectSettings"
  | "closeProject"
  | "addImages"
  | "removeImages"
  | "restoreRemoved"
  | "lastRemoval"
  | "setThumbSig"
  | "updateImage"
> = (set, get) => ({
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

  luts: [],

  readOnly: false,

  photosMissing: 0,

  catalogStatus: "none",

  setCatalogStatus: status =>
    set(s => {
      s.catalog.catalogStatus = status
    }),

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
      // Projects saved before the gallery existed: list the LUTs their photos already use.
      s.catalog.luts = db.luts ?? [
        ...new Set(db.images.map(img => img.editSettings.lut?.fileName).filter((f): f is string => !!f))
      ]
      s.catalog.readOnly = db.readOnly ?? false
      s.catalog.photosMissing = db.photosMissing ?? 0
      s.catalog.catalogStatus = db.catalogStatus ?? "none"
      s.catalog.selectedImageIds = []
      s.catalog.activeImageId = db.images[0]?.id ?? null
      s.catalog.filter = { ...DEFAULT_FILTER }
    }),

  updateProjectSettings: updates => {
    set(s => {
      Object.assign(s.catalog.projectSettings, updates)
    })
  },

  renameProject: name => {
    const next = name.trim()
    if (!next) return
    set(s => {
      if (!s.catalog.projectId || s.catalog.readOnly) return
      s.catalog.projectName = next
    })
  },
  closeProject: () => {
    set(s => {
      s.catalog.projectId = null
      s.catalog.projectName = ""
      s.catalog.images = []
      s.catalog.collections = []
      s.catalog.smartCollections = []
      s.catalog.presets = []
      s.catalog.exportPresets = []
      s.catalog.keywordSets = []
      s.catalog.luts = []
      s.catalog.readOnly = false
      s.catalog.photosMissing = 0
      s.catalog.catalogStatus = "none"
      s.catalog.selectedImageIds = []
      s.catalog.activeImageId = null
      s.catalog.thumbSigs = {}
      s.catalog.lastRemoval = null
    })
    emit("images-removed", { ids: [], all: true })
  },

  addImages: (records, projectId) => {
    if (get().catalog.projectId !== projectId) return false
    set(s => {
      s.catalog.images.push(...records)
      if (!s.catalog.activeImageId && records.length > 0) {
        s.catalog.activeImageId = records[0].id
      }
    })
    return true
  },

  lastRemoval: null,

  removeImages: (ids, opts) => {
    const snapshot = opts?.undoable ? captureRemoval(get().catalog, ids) : null
    set(s => {
      if (snapshot) {
        s.catalog.lastRemoval = snapshot
        s.catalog.lastBatch = null // one Undo level: the most recent action wins
      }
      const idSet = new Set(ids)
      s.catalog.images = s.catalog.images.filter(img => !idSet.has(img.id))
      s.catalog.selectedImageIds = s.catalog.selectedImageIds.filter(id => !idSet.has(id))
      for (const collection of s.catalog.collections) {
        collection.imageIds = collection.imageIds.filter(id => !idSet.has(id))
      }
      if (s.catalog.activeImageId && idSet.has(s.catalog.activeImageId)) {
        s.catalog.activeImageId = s.catalog.images[0]?.id ?? null
      }
      for (const id of ids) delete s.catalog.thumbSigs[id]
    })
    emit("images-removed", { ids })
  },

  restoreRemoved: () => {
    const snapshot = get().catalog.lastRemoval
    if (!snapshot) return 0
    let restored = 0
    set(s => {
      restored = restoreRemoval(s.catalog, snapshot)
      s.catalog.lastRemoval = null
    })
    return restored
  },

  setThumbSig: (imageId, sig) => {
    if (get().catalog.thumbSigs[imageId] === sig) return
    set(s => {
      // A primitive write into the map; components read `thumbSigs[id]`, a
      // primitive selector, so only the one affected cell re-resolves.
      s.catalog.thumbSigs[imageId] = sig
    })
    // Debounced — a burst of regenerations collapses into one save.
  },

  updateImage: (id, updates) => {
    set(s => {
      const img = s.catalog.images.find(i => i.id === id)
      if (img) Object.assign(img, updates)
    })
  },

  addLut: fileName =>
    set(s => {
      if (!s.catalog.luts.includes(fileName)) s.catalog.luts.push(fileName)
    }),

  removeLut: fileName =>
    set(s => {
      s.catalog.luts = s.catalog.luts.filter(f => f !== fileName)
    })
})
