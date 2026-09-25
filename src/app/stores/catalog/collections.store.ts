import type { StateCreator } from "zustand"
import { uuid } from "@/shared/helpers/uuid.helper"
import type { AppStore, CatalogSlice } from "../types/stores.types"

/** A slice part: a subset of the catalog slice's state and actions, composed by `../catalog.store`. */
type Part<K extends keyof CatalogSlice> = StateCreator<
  AppStore,
  [["zustand/immer", never]],
  [],
  Pick<CatalogSlice, K>
>

/**
 * Collections, smart collections and keyword sets.
 * @param set - Zustand (immer) state setter.
 * @returns The collection actions.
 */
export const createCollectionsPart: Part<
  | "createCollection"
  | "renameCollection"
  | "deleteCollection"
  | "addToCollection"
  | "removeFromCollection"
  | "reorderInCollection"
  | "reorderCollections"
  | "createSmartCollection"
  | "deleteSmartCollection"
  | "reorderSmartCollections"
  | "createKeywordSet"
  | "updateKeywordSet"
  | "deleteKeywordSet"
> = set => ({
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
    return id
  },

  renameCollection: (id, name) => {
    set(s => {
      const c = s.catalog.collections.find(c => c.id === id)
      if (c) c.name = name
    })
  },

  deleteCollection: id => {
    set(s => {
      s.catalog.collections = s.catalog.collections.filter(c => c.id !== id)
      if (s.catalog.filter.collectionId === id) s.catalog.filter.collectionId = null
    })
  },

  addToCollection: (imageIds, collectionId) => {
    set(s => {
      const c = s.catalog.collections.find(c => c.id === collectionId)
      if (!c) return
      for (const id of imageIds) {
        if (!c.imageIds.includes(id)) c.imageIds.push(id)
      }
    })
  },

  removeFromCollection: (imageIds, collectionId) => {
    set(s => {
      const c = s.catalog.collections.find(c => c.id === collectionId)
      if (!c) return
      c.imageIds = c.imageIds.filter(id => !imageIds.includes(id))
    })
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
  },

  reorderCollections: orderedIds => {
    set(s => {
      const byId = new Map(s.catalog.collections.map(c => [c.id, c]))
      const next = orderedIds.map(id => byId.get(id)).filter((c): c is NonNullable<typeof c> => !!c)
      // Any collection missing from orderedIds (shouldn't happen) is appended.
      for (const c of s.catalog.collections) if (!orderedIds.includes(c.id)) next.push(c)
      s.catalog.collections = next
    })
  },

  createSmartCollection: sc => {
    set(s => {
      s.catalog.smartCollections.push(sc)
    })
  },

  deleteSmartCollection: id => {
    set(s => {
      s.catalog.smartCollections = s.catalog.smartCollections.filter(c => c.id !== id)
      if (s.catalog.filter.smartCollectionId === id) s.catalog.filter.smartCollectionId = null
    })
  },

  reorderSmartCollections: orderedIds => {
    set(s => {
      const byId = new Map(s.catalog.smartCollections.map(c => [c.id, c]))
      const next = orderedIds.map(id => byId.get(id)).filter((c): c is NonNullable<typeof c> => !!c)
      for (const c of s.catalog.smartCollections) if (!orderedIds.includes(c.id)) next.push(c)
      s.catalog.smartCollections = next
    })
  },

  createKeywordSet: (name, keywords) => {
    const id = uuid()
    set(s => {
      s.catalog.keywordSets.push({ id, name, keywords: [...new Set(keywords.map(k => k.trim()).filter(Boolean))] })
    })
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
  },

  deleteKeywordSet: id => {
    set(s => {
      s.catalog.keywordSets = s.catalog.keywordSets.filter(k => k.id !== id)
    })
  }
})
