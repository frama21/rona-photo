/** Static tables and pure helpers of the export form (labels, defaults, merging saved settings). */
import type {
  ExportColorSpace,
  ExportFormat,
  ExportSettings,
  MetadataMode,
  ResizeMode,
  SharpenTarget,
  WatermarkSettings
} from "@engine/domain/preset"
import { EXPORT_DEFAULTS } from "@shared/config/constants"

export const DEFAULT_WATERMARK: WatermarkSettings = {
  enabled: false,
  kind: "text",
  text: "",
  imageRef: null,
  position: "bottom-right",
  opacity: 50,
  scale: 3
}

export const MAX_LOGO_BYTES = 5 * 1024 * 1024

/** Settings ▸ Performance ▸ Default export quality (UID §14.4) seeds `quality`; a used quality is restored over it. */
export function defaultSettings(defaultQuality: number): ExportSettings {
  return {
    ...EXPORT_DEFAULTS,
    quality: defaultQuality,
    namingTemplate: "{OriginalName}",
    watermark: { ...DEFAULT_WATERMARK }
  }
}

/** Saved/preset settings laid over the defaults (older ones lack newer fields, e.g. the watermark kind). */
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

export const RESIZE_LABELS: Record<ResizeMode, string> = {
  original: "Original",
  "long-edge": "Long Edge",
  "short-edge": "Short Edge",
  width: "Width",
  height: "Height",
  megapixels: "Megapixels"
}

export const SHARPEN_LABELS: Record<SharpenTarget, string> = {
  none: "None",
  screen: "Screen",
  matte: "Matte",
  glossy: "Glossy"
}

export const METADATA_LABELS: Record<MetadataMode, string> = {
  all: "All",
  copyright: "Copyright Only",
  none: "None"
}

export const WATERMARK_POSITIONS: Array<{ value: WatermarkSettings["position"]; label: string }> = [
  { value: "top-left", label: "Top Left" },
  { value: "top-right", label: "Top Right" },
  { value: "center", label: "Center" },
  { value: "bottom-left", label: "Bottom Left" },
  { value: "bottom-right", label: "Bottom Right" }
]
