import type { ProjectDB } from "@/core/entities/project-db"
import type { ProjectState } from "../types"

/** Fields an edit in Develop changes together. */
export const DEVELOP = new Set(["editSettings", "masks", "processed", "editedAt", "history", "historyIndex"])
/** Of those, what a slider still being dragged changes: noted when the edit ends, not at every step of the drag. */
export const DRAG = new Set(["editSettings", "masks", "processed", "editedAt"])

/** Store field and database field of each journaled project part (`thumbSigs` are rebuilt, so they are not noted). */
export const PARTS = {
  projectName: "name",
  projectSettings: "settings",
  collections: "collections",
  smartCollections: "smartCollections",
  presets: "presets",
  exportPresets: "exportPresets",
  keywordSets: "keywordSets",
  luts: "luts"
} as const satisfies Partial<Record<keyof ProjectState, keyof ProjectDB>>
