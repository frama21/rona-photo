import type { ExportSettings } from "@/shared/entities/preset"
import type { MessageKey, t as Translate } from "@/shared/i18n"

const RESIZE: Record<string, MessageKey> = {
  original: "export.summary.original",
  "long-edge": "export.summary.long-edge",
  "short-edge": "export.summary.short-edge",
  width: "export.summary.width",
  height: "export.summary.height",
  megapixels: "export.summary.megapixels"
}

const COLOR: Record<string, string> = { srgb: "sRGB", "adobe-rgb": "Adobe RGB", "display-p3": "Display P3" }

/**
 * One line that says what an export will produce ("JPEG · quality 85 · 2048 px long edge · sRGB · 12 photos").
 * @param settings - The export settings.
 * @param count - Number of photos.
 * @param t - The translate function.
 * @returns The summary line.
 */
export function describeExport(settings: ExportSettings, count: number, t: typeof Translate): string {
  const lossy = settings.format === "jpeg"
  const value = settings.resizeMode === "megapixels" ? settings.resizeValue / 100 : settings.resizeValue
  const parts = [
    settings.format.toUpperCase(),
    lossy
      ? t("export.summary.quality", { quality: settings.quality })
      : t(settings.bitDepth === 16 ? "export.summary.bit-16" : "export.summary.bit-8"),
    t(RESIZE[settings.resizeMode] ?? RESIZE.original, { value }),
    COLOR[settings.colorSpace] ?? settings.colorSpace,
    t("common.photo-count", { count })
  ]
  return parts.join(" · ")
}
