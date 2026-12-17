import type { ImageRecord } from "@/core/entities/image-record"
import type { ExportSettings } from "@/core/entities/preset"
import type { ExifWriteSource } from "@/core/codecs/exif/types"
import type { SourceFormat } from "@/core/export/types"

/**
 * Whether the original file's Exif/APP1 bytes can be copied into the export verbatim, instead of synthesising a fresh
 * block. Only true for JPEG→JPEG in "All" mode, and only with `includeLocation` on: the original's bytes carry GPS
 * whenever the source photo has it, and there is no cheap way to strip just that from an opaque byte copy — so when
 * location must be omitted (the default, SRS-NFR-017), the synthesised path is used instead, which already honours it.
 * @param settings - Format, metadata mode and location option.
 * @param sourceMimeType - The original's MIME type.
 * @returns True when the original EXIF can be copied.
 */
export function canCopyOriginalExif(
  settings: Pick<ExportSettings, "format" | "metadata" | "includeLocation">,
  sourceMimeType: string
): boolean {
  return (
    settings.format === "jpeg" &&
    settings.metadata === "all" &&
    settings.includeLocation &&
    sourceMimeType === "image/jpeg"
  )
}

/**
 * How the worker should decode the source.
 * @param image - The photo.
 * @param hasOriginal - Whether the original file (not a preview) is the source.
 * @returns The source format.
 */
export function sourceFormatFor(image: ImageRecord, hasOriginal: boolean): SourceFormat {
  if (hasOriginal && image.enhanced) return "enhanced-dng"
  if (hasOriginal && image.isRaw) return "raw"
  return "image"
}

/**
 * The metadata to write into the export.
 * @param image - The photo.
 * @param settings - The export settings.
 * @returns The Exif source, or null when metadata is off.
 */
export function exifSourceFor(image: ImageRecord, settings: ExportSettings): ExifWriteSource | null {
  if (settings.metadata === "none") return null
  return {
    exif: image.exif,
    metadata: image.metadata,
    mode: settings.metadata === "copyright" ? "copyright" : "all",
    includeLocation: settings.includeLocation
  }
}
