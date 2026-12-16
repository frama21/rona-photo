/** What a project database is when it is made or opened: pure rules, nothing is read or written here. */
import { hydrateEditSettings } from "@/core/entities/edit-settings"
import { hydrateProcessVersion } from "@/core/entities/image-record"
import { DB_VERSION } from "@/core/entities/project-db/constants"
import { defaultSmartCollections, migrateProjectDB, type ProjectDB } from "@/core/entities/project-db"

/**
 * A new, empty project database.
 * @param id - The project id.
 * @param name - The project name.
 * @param mode - Folder-bound or browser storage.
 * @param newId - Names the default smart collections.
 * @returns The database.
 */
export function emptyProjectDB(
  id: string,
  name: string,
  mode: "directory" | "opfs",
  newId: () => string
): ProjectDB {
  const now = new Date().toISOString()
  return {
    version: DB_VERSION,
    id,
    name,
    createdAt: now,
    updatedAt: now,
    settings: { mode, previewResolution: 1920, writeSidecars: mode === "directory" },
    images: [],
    collections: [],
    smartCollections: defaultSmartCollections(newId),
    presets: [],
    exportPresets: []
  }
}

/**
 * How a database may be opened (SRS-DAT-002…004): a newer one opens read-only and untouched, an older one is backed up
 * before anything can write the migrated form back, and one with photos that could not be read is never written.
 * @param raw - The database as read.
 * @param photosMissing - Photos no copy of which could be read.
 * @returns The database to open, whether it is read-only, and whether it was migrated (so `raw` must be kept first).
 */
export function openPlan(raw: ProjectDB, photosMissing: number) {
  const migration = migrateProjectDB(raw)
  return {
    db: migration.db,
    // With photos no copy of which could be read, saving would make the loss permanent.
    readOnly: migration.status === "newer" || photosMissing > 0,
    upgraded: migration.status === "ok" && migration.applied.length > 0
  }
}

/**
 * Freezes a freshly read value all the way down. The store takes a photo's records as they are when they are already
 * frozen (walking 10,000 of them in immer cost a third of a second), and the saver may trust a frozen photo to be the
 * one it wrote.
 * @param value - Data read from a database.
 * @returns The same value.
 */
function deepFreeze<T>(value: T): T {
  if (typeof value === "object" && value !== null && !Object.isFrozen(value)) {
    for (const key in value) deepFreeze(value[key])
    Object.freeze(value)
  }
  return value
}

/**
 * A database as the app loads it: every persisted part, photos filled in with what older builds did not write.
 * @param db - The database.
 * @returns The project.
 */
export function toLoadedProject(db: ProjectDB) {
  return {
    id: db.id,
    name: db.name,
    mode: db.settings.mode,
    settings: db.settings,
    createdAt: db.createdAt,
    // Settings written by an older build can lack fields this build renders
    // with; hydrating on load keeps the engine from ever seeing `undefined`.
    images: db.images.map(img =>
      deepFreeze(
        hydrateProcessVersion({
          ...img,
          editSettings: hydrateEditSettings(img.editSettings),
          // Undo and snapshots restore these verbatim, so they need the same fill-in as the live settings.
          history: (img.history ?? []).map(h => ({ ...h, settings: hydrateEditSettings(h.settings) })),
          snapshots: (img.snapshots ?? []).map(s => ({ ...s, settings: hydrateEditSettings(s.settings) }))
        })
      )
    ),
    collections: db.collections,
    smartCollections: db.smartCollections,
    presets: db.presets,
    exportPresets: db.exportPresets,
    // v1.3.0 forgot this line: keyword sets vanished on every open and the next save wrote the empty list.
    keywordSets: db.keywordSets,
    luts: db.luts,
    thumbSigs: db.thumbSigs ?? {}
  }
}
