/** Static tables and pure helpers of the export form (labels, defaults, merging saved settings). */

import type { ExportSettings } from "@/shared/entities/preset"
import { EXPORT_DEFAULTS } from "@/app/config/app.config"
import type { ImageRecord } from "@/shared/entities/image-record"
import { DEFAULT_WATERMARK } from "@/features/export/constants/export-form.constants"

/**
 * A metadata override wins over the camera's own reading — the same precedence the Exif writer uses.
 * @param record - The photo.
 * @returns True when it has a location.
 */
export function recordHasLocation(record: Pick<ImageRecord, "metadata" | "exif">): boolean {
  return !!(record.metadata.location ?? record.exif.gps)
}

/**
 * Whether any photo in the batch carries location (SRS-NFR-017: the export dialog warns before including it).
 * @param records - The photos.
 * @returns True when at least one has a location.
 */
export function anyRecordHasLocation(records: ReadonlyArray<Pick<ImageRecord, "metadata" | "exif">>): boolean {
  return records.some(recordHasLocation)
}

/**
 * Settings ▸ Performance ▸ Default export quality (UID §14.4) seeds `quality`; a used quality is restored over it.
 * @param defaultQuality - The default JPEG quality.
 * @returns The default export settings.
 */
export function defaultSettings(defaultQuality: number): ExportSettings {
  return {
    ...EXPORT_DEFAULTS,
    quality: defaultQuality,
    namingTemplate: "{OriginalName}",
    watermark: { ...DEFAULT_WATERMARK }
  }
}

/**
 * Saved/preset settings laid over the defaults (older ones lack newer fields, e.g. the watermark kind). Copyright is
 * always written now, so an older "none" (no metadata) becomes "copyright"; the saved preset itself is unchanged.
 * @param defaultQuality - The default JPEG quality.
 * @param saved - The saved or preset settings.
 * @returns Complete export settings.
 */
export function mergeSettings(defaultQuality: number, saved: Partial<ExportSettings>): ExportSettings {
  const merged = {
    ...defaultSettings(defaultQuality),
    ...saved,
    watermark: { ...DEFAULT_WATERMARK, ...saved.watermark }
  }
  if (merged.metadata === "none") merged.metadata = "copyright"
  // An old or imported preset may carry no usable opacity: a missing one must not mean "fully solid".
  if (!Number.isFinite(merged.watermark.opacity)) merged.watermark.opacity = DEFAULT_WATERMARK.opacity
  return merged
}
