import { toColorLabel } from "@/core/entities/image-record"
import { emit } from "@/shared/events"
import type { CatalogPart } from "../types"

/**
 * Ratings, colour labels, flags and keywords.
 * @param set - Zustand (immer) state setter.
 * @returns The organisation actions.
 */
export const createOrganisationPart: CatalogPart<
  "setRating" | "setColorLabel" | "setFlag" | "addKeywords" | "removeKeyword"
> = set => ({
  setRating: (ids, rating) => {
    set(s => {
      for (const img of s.catalog.images) {
        if (ids.includes(img.id)) img.rating = rating
      }
    })
    emit("photo-marked", { kind: "rating", ids, value: rating })
  },

  setColorLabel: (ids, label) => {
    // Only a preset or a canonical hex is stored; anything else clears the label.
    const value = toColorLabel(label)
    set(s => {
      for (const img of s.catalog.images) {
        if (ids.includes(img.id)) img.colorLabel = value
      }
    })
    emit("photo-marked", { kind: "label", ids, value })
  },

  setFlag: (ids, flag) => {
    set(s => {
      for (const img of s.catalog.images) {
        if (ids.includes(img.id)) img.flag = flag
      }
    })
    emit("photo-marked", { kind: "flag", ids, value: flag })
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
  },

  removeKeyword: (ids, keyword) => {
    set(s => {
      for (const img of s.catalog.images) {
        if (!ids.includes(img.id)) continue
        img.keywords = img.keywords.filter(k => k !== keyword)
      }
    })
  }
})
