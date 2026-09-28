import type { EditSettings, PanelKey } from "@/shared/entities/edit-settings"

export type PresetCategory = "user" | "favorites" | "built-in"

export interface Preset {
  id: string
  name: string
  /** Folder/category label for organization (PRD FR-PRE-001). */
  folder: string
  category: PresetCategory
  createdAt: string
  /** Panels captured by this preset (partial presets, PRD FR-PRE-002). */
  panels: PanelKey[]
  settings: Partial<EditSettings>
}

/** Export configuration presets (PRD FR-EXP-003). */
export interface ExportPreset {
  id: string
  name: string
  settings: ExportSettings
}

export type ExportFormat = "jpeg" | "png" | "tiff"
/** Bits per channel for PNG/TIFF output (JPEG is always 8). */
export type BitDepth = 8 | 16
export type ExportColorSpace = "srgb" | "adobe-rgb" | "display-p3"
export type ResizeMode = "original" | "long-edge" | "short-edge" | "width" | "height" | "megapixels"
export type SharpenTarget = "none" | "screen" | "matte" | "glossy"
/** "all" = copyright plus camera info; "copyright" = copyright only. "none" only exists in older saved settings. */
export type MetadataMode = "all" | "copyright" | "none"

export type WatermarkKind = "text" | "image"

export interface WatermarkSettings {
  enabled: boolean
  /** Text or a logo/graphic. Older saved settings lack this — treat as 'text'. */
  kind?: WatermarkKind
  text: string
  /** Asset filename of the uploaded logo in project storage (image kind). */
  imageRef?: string | null
  /** Where on the photo, as a 3×3 grid; `center` is the middle of the grid. */
  position:
    | "top-left"
    | "top-center"
    | "top-right"
    | "center-left"
    | "center"
    | "center-right"
    | "bottom-left"
    | "bottom-center"
    | "bottom-right"
  opacity: number // 0..100
  /** Text: font size as % of image width. Image: logo width as % of image width. */
  scale: number
}

export interface ExportSettings {
  format: ExportFormat
  /** PNG/TIFF bit depth; absent = 8 (back-compat with saved settings). */
  bitDepth?: BitDepth
  /** JPEG quality 1..100 (ignored for PNG/TIFF). */
  quality: number
  colorSpace: ExportColorSpace
  resizeMode: ResizeMode
  /** Pixels for edge modes, megapixels ×100 for MP mode. */
  resizeValue: number
  ppi: number
  sharpenFor: SharpenTarget
  metadata: MetadataMode
  /** Location (GPS) is written only when this is explicitly true (SRS-NFR-017); it never survives in "copyright"/"none". */
  includeLocation: boolean
  watermark: WatermarkSettings
  /** Naming template supporting {OriginalName}, {Sequence}, {Date} plus literals. */
  namingTemplate: string
}
