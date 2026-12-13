import { CURRENT_SCHEMA } from "@/shared/entities/project-db/constants/migrate.constants"
import type { ProjectDB } from "../types/project-db.types"
import { DB_VERSION } from "@/shared/entities/project-db/constants/build.constants"
import type { ProjectDbSource } from "@/shared/entities/project-db/types/build.types"

/**
 * Snapshot of the catalog as a ProjectDB, or null when no project is open. `updatedAt` is passed in so the function stays pure.
 * @param catalog - The catalog state.
 * @param updatedAt - The save time, ISO 8601.
 * @returns The database to write, or null.
 */
export function buildProjectDB(catalog: ProjectDbSource, updatedAt: string): ProjectDB | null {
  if (!catalog.projectId) return null
  return {
    version: DB_VERSION,
    schemaVersion: CURRENT_SCHEMA,
    id: catalog.projectId,
    name: catalog.projectName,
    createdAt: catalog.projectCreatedAt,
    updatedAt,
    settings: catalog.projectSettings,
    images: catalog.images,
    collections: catalog.collections,
    smartCollections: catalog.smartCollections,
    presets: catalog.presets,
    exportPresets: catalog.exportPresets,
    keywordSets: catalog.keywordSets,
    luts: catalog.luts,
    thumbSigs: catalog.thumbSigs
  }
}
