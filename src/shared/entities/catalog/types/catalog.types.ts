/** Shared catalogue `.creative-suite.json` v1 (E2): the types of the contract kept in design-system/lib/catalog-schema.ts. */
export type CatalogRating = 0 | 1 | 2 | 3 | 4 | 5
export type CatalogLabel = "red" | "yellow" | "green" | "blue" | "purple"
export type CatalogFlag = "pick" | "reject" | null
export type CatalogStatus = "valid" | "readonly" | "corrupt"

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
}

export interface CatalogCollection {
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
