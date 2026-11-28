import type { Catalog, CatalogStatus } from "@/shared/entities/catalog"

/** The facts a new catalog entry needs from the file on disk. */
export interface FileInfo {
  size: number
  mtime: number
  fp: string
}

/** What reading the catalog found: no file yet, or its status and (unless corrupt) its content. */
export type CatalogRead =
  { status: "none"; catalog: null; text: null } | { status: CatalogStatus; catalog: Catalog | null; text: string }

/** Why a write did not happen, or that it did. `unchanged`: nothing to write. */
export type CatalogWrite = "written" | "unchanged" | "readonly" | "corrupt"

/** A file on disk that an entry with several candidates may have moved to. */
export interface CatalogCandidate {
  path: string
  size: number
  modified: number
}

/** An entry whose file has more than one candidate: the user is asked which one it is. */
export interface Ambiguity {
  id: string
  path: string
  candidates: CatalogCandidate[]
}
