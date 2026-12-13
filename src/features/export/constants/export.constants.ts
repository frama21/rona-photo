import type { ExportSettings } from "@/shared/entities/preset"
import type { ExportDestination } from "@/features/export/types/export.types"

export const LAST_SETTINGS_KEY = "last-export-settings"

export const LAST_EXPORT_DIR_KEY = "last-export-dir"

// ---- Watermark assets (logo/graphic) -----------------------------------

/** Logos live in the project's generic asset bucket so they survive reloads. */
export const WATERMARK_ASSET_KIND = "masks" as const

/** File extension per export format (PNG when unlisted). */
export const FILE_EXTENSIONS: Partial<Record<ExportSettings["format"], string>> = { jpeg: "jpg", tiff: "tif" }

/** The default destination: the browser's downloads. */
export const DOWNLOADS: ExportDestination = { kind: "downloads" }
