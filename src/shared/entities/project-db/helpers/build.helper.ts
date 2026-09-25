import { CURRENT_SCHEMA } from "./migrate.helper"
import type { ImageRecord } from "../../image-record"
import type { ExportPreset, Preset } from "../../preset"
import type {
  Collection,
  KeywordSet,
  ProjectDB,
  ProjectSettings,
  SmartCollection
} from "../types/project-db.types"

/** Format tag of the database written by every v1.x build; kept verbatim so older builds can still open v2 files (ADR-0008). */
export const DB_VERSION = "1.0.0"

/** The catalog fields that make up the persisted project, as the store exposes them (structural, so the engine never imports the store). */
interface ProjectDbSource {
  projectId: string | null
  projectName: string
  projectCreatedAt: string
  projectSettings: ProjectSettings
  images: ImageRecord[]
  collections: Collection[]
  smartCollections: SmartCollection[]
  presets: Preset[]
  exportPresets: ExportPreset[]
  keywordSets: KeywordSet[]
  luts: string[]
  thumbSigs: Record<string, string>
}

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
