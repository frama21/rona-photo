import type { ExportDestination } from "@/features/export/types"

export const LAST_SETTINGS_KEY = "last-export-settings"

export const LAST_EXPORT_DIR_KEY = "last-export-dir"

// ---- Watermark assets (logo/graphic) -----------------------------------

/** Logos live in the project's generic asset bucket so they survive reloads. */
export const WATERMARK_ASSET_KIND = "masks" as const

/** The default destination: the browser's downloads. */
export const DOWNLOADS: ExportDestination = { kind: "downloads" }
