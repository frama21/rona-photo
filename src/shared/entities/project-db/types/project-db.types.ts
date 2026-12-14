import type { ImageRecord } from "@/shared/entities/image-record"
import type { ExportPreset, Preset } from "@/shared/entities/preset"

export type ProjectMode = "directory" | "opfs"

export interface ProjectSettings {
  /** 'directory' = bound to a folder via File System Access API; 'opfs' = originals copied into OPFS. */
  mode: ProjectMode
  previewResolution: number
  writeSidecars: boolean
}

export type SmartRuleField =
  | "rating"
  | "colorLabel"
  | "flag"
  | "iso"
  | "aperture"
  | "focalLength"
  | "camera"
  | "lens"
  | "keyword"
  | "fileName"
  | "isRaw"
  | "processed"

export type SmartRuleOp = "eq" | "neq" | "gt" | "gte" | "lt" | "lte" | "contains"

export interface SmartRule {
  field: SmartRuleField
  op: SmartRuleOp
  value: string | number | boolean
}

export interface SmartCollection {
  id: string
  name: string
  match: "all" | "any"
  rules: SmartRule[]
}

export interface Collection {
  id: string
  name: string
  imageIds: string[]
  createdAt: string
  /** True once RONA has seen this collection in the shared catalog; if the catalog later lacks it, another app deleted it. */
  catalogSynced?: true
}

/** A named, reusable set of keywords for one-click tagging (FR-META-005). */
export interface KeywordSet {
  id: string
  name: string
  /** Keywords in this set (may be hierarchical `a/b/c` paths). */
  keywords: string[]
}

/** Project database persisted as JSON (PRD §6.1). */
export interface ProjectDB {
  /** Legacy format tag (always "1.0.0"); see `schemaVersion` for the evolving version. */
  version: string
  /** Additive schema version; absent = 1 (written by v1.x). Migrations live in lib/migrate.ts. */
  schemaVersion?: number
  id: string
  name: string
  createdAt: string
  updatedAt: string
  settings: ProjectSettings
  images: ImageRecord[]
  collections: Collection[]
  smartCollections: SmartCollection[]
  presets: Preset[]
  exportPresets: ExportPreset[]
  /** Reusable keyword sets (optional; absent in older projects). */
  keywordSets?: KeywordSet[]
  /** Imported LUT file names for the LUT gallery (optional; absent in older projects). */
  luts?: string[]
  /** Which thumbnail generation is on disk per image id (optional; absent = import gen). */
  thumbSigs?: Record<string, string>
}

/** Entry in the recent-projects list on the Welcome screen. */
export interface RecentProject {
  id: string
  name: string
  mode: ProjectMode
  imageCount: number
  lastOpenedAt: string
}
