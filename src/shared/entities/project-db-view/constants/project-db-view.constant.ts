import type { DbApp, DbLabel } from "../types/project-db-view.types"

/** Database file names per app, in reading order: the first found wins, the rest are NATA's old names. */
export const PROJECT_DB_FILES: Record<DbApp, readonly string[]> = {
  nata: [".nata-sort-db.json", "nata-sort-db.json", "nata-photo-db.json", "photo-sorter-db.json"],
  rona: [".rona-db.json"],
  kala: [".kala-video-db.json"]
}

/** The newest database version each app knows; newer is `readonly`. */
export const KNOWN_DB_VERSION: Record<DbApp, number> = { nata: 2, rona: 2, kala: 5 }

export const DB_LABELS: readonly DbLabel[] = ["red", "yellow", "green", "blue", "purple"]
