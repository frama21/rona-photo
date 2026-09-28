import type { ExportSettings } from "@/shared/entities/preset"
import type { t as Translate } from "@/shared/i18n"
import { RESIZE, COLOR } from "@/modules/export/constants/export-summary.constant"

/**
 * One line that says what an export will produce ("JPEG · quality 85 · 2048 px long edge · sRGB · watermark · 12 photos").
 * @param settings - The export settings.
 * @param count - Number of photos.
 * @param t - The translate function.
 * @returns The summary line.
 */
export function describeExport(settings: ExportSettings, count: number, t: typeof Translate): string {
  const lossy = settings.format === "jpeg"
  const value = settings.resizeMode === "megapixels" ? settings.resizeValue / 100 : settings.resizeValue
  const bitKey = settings.bitDepth === 16 ? "export.summary.bit-16" : "export.summary.bit-8"
  const encoding = lossy ? t("export.summary.quality", { quality: settings.quality }) : t(bitKey)
  const parts = [
    settings.format.toUpperCase(),
    encoding,
    t(RESIZE[settings.resizeMode] ?? RESIZE.original, { value }),
    COLOR[settings.colorSpace] ?? settings.colorSpace,
    ...(settings.watermark?.enabled ? [t("export.summary.watermark")] : []),
    t("common.photo-count", { count })
  ]
  return parts.join(" · ")
}
