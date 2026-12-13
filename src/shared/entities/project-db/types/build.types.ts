import type { ProjectSettings, Collection, SmartCollection, KeywordSet } from "./project-db.types"
import type { ImageRecord } from "@/shared/entities/image-record"
import type { Preset, ExportPreset } from "@/shared/entities/preset"

/** The catalog fields that make up the persisted project, as the store exposes them (structural, so the engine never imports the store). */
export interface ProjectDbSource {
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
