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
