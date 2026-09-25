/** Persisted file names (byte-compatible with every released version: never rename). */

export const PROJECT_DB_FILENAME = "project-db.json"
/** Pre-migration copy of the database (SRS-DAT-003); the leading dot keeps the folder one out of the photo scan. */
export const PROJECT_DB_BACKUP_FILENAME = "project-db.v1.bak.json"
export const PROJECT_DB_BACKUP_FOLDER_FILENAME = ".lumen-db.v1.bak"
/**
 * The in-folder database for directory-mode projects (FR-CAT-001). The leading
 * dot is load-bearing: `scanDirectory` skips names starting with '.', so the DB
 * and its `.bak` sibling are never re-imported as photos.
 */
export const PROJECT_DB_FOLDER_FILENAME = ".lumen-db.json"
