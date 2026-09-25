/** Static tables and pure helpers of the export form (labels, defaults, merging saved settings). */
import type {
  ExportColorSpace,
  ExportFormat,
  ExportSettings,
  MetadataMode,
  ResizeMode,
  SharpenTarget,
  WatermarkSettings
} from "@/shared/entities/preset"
import { EXPORT_DEFAULTS } from "@/shared/config/constants"
import type { MessageKey } from "@/shared/i18n"
import type { ImageRecord } from "@/shared/entities/image-record"

const DEFAULT_WATERMARK: WatermarkSettings = {
  enabled: false,
  kind: "text",
  text: "",
  imageRef: null,
  position: "bottom-right",
  opacity: 50,
  scale: 3
}

export const MAX_LOGO_BYTES = 5 * 1024 * 1024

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
 * Saved/preset settings laid over the defaults (older ones lack newer fields, e.g. the watermark kind).
 * @param defaultQuality - The default JPEG quality.
 * @param saved - The saved or preset settings.
 * @returns Complete export settings.
 */
export function mergeSettings(defaultQuality: number, saved: Partial<ExportSettings>): ExportSettings {
  return {
    ...defaultSettings(defaultQuality),
    ...saved,
    watermark: { ...DEFAULT_WATERMARK, ...saved.watermark }
  }
}

export const FORMAT_LABELS: Record<ExportFormat, string> = { jpeg: "JPEG", png: "PNG", tiff: "TIFF" }

export const COLOR_SPACE_LABELS: Record<ExportColorSpace, string> = {
  srgb: "sRGB",
  "adobe-rgb": "Adobe RGB",
  "display-p3": "Display P3"
}

export const RESIZE_LABELS: Record<ResizeMode, MessageKey> = {
  original: "export.resize.original",
  "long-edge": "export.resize.long-edge",
  "short-edge": "export.resize.short-edge",
  width: "export.resize.width",
  height: "export.resize.height",
  megapixels: "export.resize.megapixels"
}

export const SHARPEN_LABELS: Record<SharpenTarget, MessageKey> = {
  none: "export.sharpen.none",
  screen: "export.sharpen.screen",
  matte: "export.sharpen.matte",
  glossy: "export.sharpen.glossy"
}

export const METADATA_LABELS: Record<MetadataMode, MessageKey> = {
  all: "export.metadata.all",
  copyright: "export.metadata.copyright",
  none: "export.metadata.none"
}

export const WATERMARK_POSITIONS: Array<{ value: WatermarkSettings["position"]; labelKey: MessageKey }> = [
  { value: "top-left", labelKey: "export.position.top-left" },
  { value: "top-right", labelKey: "export.position.top-right" },
  { value: "center", labelKey: "export.position.center" },
  { value: "bottom-left", labelKey: "export.position.bottom-left" },
  { value: "bottom-right", labelKey: "export.position.bottom-right" }
]
