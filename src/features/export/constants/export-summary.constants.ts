import type { MessageKey } from "@/shared/i18n/index"

export const RESIZE: Record<string, MessageKey> = {
  original: "export.summary.original",
  "long-edge": "export.summary.long-edge",
  "short-edge": "export.summary.short-edge",
  width: "export.summary.width",
  height: "export.summary.height",
  megapixels: "export.summary.megapixels"
}

export const COLOR: Record<string, string> = { srgb: "sRGB", "adobe-rgb": "Adobe RGB", "display-p3": "Display P3" }
