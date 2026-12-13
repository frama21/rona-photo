import type { CatalogFile, CatalogLabel } from "../types/catalog.types"

/** The schema version this app writes; a newer file is read-only. */
export const CATALOG_SCHEMA_VERSION = 1
export const CATALOG_LABELS: readonly CatalogLabel[] = ["red", "yellow", "green", "blue", "purple"]
export const CATALOG_WRITERS: readonly string[] = ["nata-sort", "rona-photo", "kala-video"]
/** The per-file fields merged one by one. */
export const CATALOG_SHARED_FIELDS: readonly (keyof CatalogFile)[] = [
  "path",
  "size",
  "mtime",
  "fp",
  "rating",
  "colorLabel",
  "flag",
  "keywords",
  "missing",
  "source"
]
