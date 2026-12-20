import type { PresetLabel } from "@/core/entities/label-color"
import type { DbApp } from "../types"

/** Database file names per app, in reading order: the first found wins, the rest are NATA's old names. */
export const PROJECT_DB_FILES: Record<DbApp, readonly string[]> = {
  nata: [".nata-sort-db.json", "nata-sort-db.json", "nata-photo-db.json", "photo-sorter-db.json"],
  rona: [".rona-db.json"],
  kala: [".kala-video-db.json"]
}

/** The newest database version each app knows; newer is `readonly`. */
export const KNOWN_DB_VERSION: Record<DbApp, number> = { nata: 2, rona: 2, kala: 5 }

/** The named labels; a canonical hex colour is also read (checked with `isHexColor`). */
export const DB_LABELS: readonly PresetLabel[] = ["red", "yellow", "green", "blue", "purple"]
