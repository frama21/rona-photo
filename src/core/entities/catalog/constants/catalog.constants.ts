import type { PresetLabel } from "../../label-color"
import type { CatalogFile } from "../types"

/** The schema version this app writes (2: custom hex labels); a newer file is read-only, a v1 file is still read. */
export const CATALOG_SCHEMA_VERSION = 2
/** The named labels; a canonical hex colour is also valid (checked with `isHexColor`). */
export const CATALOG_LABELS: readonly PresetLabel[] = ["red", "yellow", "green", "blue", "purple"]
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
