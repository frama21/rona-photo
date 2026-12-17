import type { ExportSettings } from "@/core/entities/preset"

/** File extension per export format (PNG when unlisted). */
export const FILE_EXTENSIONS: Partial<Record<ExportSettings["format"], string>> = { jpeg: "jpg", tiff: "tif" }
