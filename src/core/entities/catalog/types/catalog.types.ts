import type { HexColor, PresetLabel } from "../../label-color"

/** Shared catalogue `.creative-suite.json` v2 (E2): the types of the contract kept in design-system/lib/catalog-schema.ts. */
type CatalogRating = 0 | 1 | 2 | 3 | 4 | 5
/** A preset name, or a custom colour as canonical hex (v2). */
export type CatalogLabel = PresetLabel | HexColor
type CatalogFlag = "pick" | "reject" | null
export type CatalogStatus = "valid" | "readonly" | "corrupt"

/** Where an exported file came from (E3-5): the source's path and fingerprint at export time, and the exporting app. */
export interface CatalogSource {
  path: string
  fp: string
  app: string
}

/** The data every app shares about one media file; app-specific data (edits, timeline) never goes here. */
export interface CatalogFile {
  path: string
  size: number
  mtime: number
  fp: string
  rating: CatalogRating
  colorLabel: CatalogLabel | null
  flag: CatalogFlag
  keywords: string[]
  missing?: boolean
  source?: CatalogSource
}

interface CatalogCollection {
  id: string
  name: string
  fileIds: string[]
  createdAt: string
}

export interface Catalog {
  app: "creative-suite"
  schemaVersion: number
  revision: number
  updatedAt: string
  writer: { app: "nata-sort" | "rona-photo" | "kala-video"; version: string }
  files: Record<string, CatalogFile>
  collections: CatalogCollection[]
  ext: Record<string, unknown>
}

/** A file found on disk that an entry may have moved to. */
export interface MatchCandidate {
  path: string
  size: number
  fp: string
}

export interface MatchResult {
  /** Entries whose path still exists (a `missing` mark is cleared). */
  found: string[]
  /** Entries whose file moved to exactly one candidate: the new path. */
  moved: Record<string, string>
  /** Entries with no candidate: marked `missing`, metadata kept. */
  missing: string[]
  /** Entries with several candidates: kept, not guessed; the user is asked. */
  ambiguous: Record<string, string[]>
}
