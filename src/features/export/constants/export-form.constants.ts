import type {
  WatermarkSettings,
  ExportFormat,
  ExportColorSpace,
  ResizeMode,
  SharpenTarget
} from "@/shared/entities/preset/index"
import type { MessageKey } from "@/shared/i18n/index"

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

/** The 3×3 watermark positions in reading order (rows top → bottom, columns left → right). */
export const WATERMARK_POSITIONS: Array<{ value: WatermarkSettings["position"]; labelKey: MessageKey }> = [
  { value: "top-left", labelKey: "export.position.top-left" },
  { value: "top-center", labelKey: "export.position.top-center" },
  { value: "top-right", labelKey: "export.position.top-right" },
  { value: "center-left", labelKey: "export.position.center-left" },
  { value: "center", labelKey: "export.position.center" },
  { value: "center-right", labelKey: "export.position.center-right" },
  { value: "bottom-left", labelKey: "export.position.bottom-left" },
  { value: "bottom-center", labelKey: "export.position.bottom-center" },
  { value: "bottom-right", labelKey: "export.position.bottom-right" }
]

/** File-name tokens offered as chips. */
export const NAMING_TOKENS = ["{OriginalName}", "{Sequence}", "{Date}"] as const
