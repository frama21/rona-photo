import type { ExportSettings } from "@engine/domain/preset"

const RESIZE: Record<string, (v: number) => string> = {
  original: () => "original size",
  "long-edge": v => `${v} px long edge`,
  "short-edge": v => `${v} px short edge`,
  width: v => `${v} px wide`,
  height: v => `${v} px high`,
  megapixels: v => `${(v / 100).toFixed(1)} MP`
}

const COLOR: Record<string, string> = { srgb: "sRGB", "adobe-rgb": "Adobe RGB", "display-p3": "Display P3" }

/** One line that says what an export will produce ("JPEG · quality 85 · 2048 px long edge · sRGB · 12 photos"). */
export function describeExport(settings: ExportSettings, count: number): string {
  const format = settings.format.toUpperCase()
  const lossy = settings.format === "jpeg"
  const parts = [
    format,
    lossy ? `quality ${settings.quality}` : settings.bitDepth === 16 ? "16-bit" : "8-bit",
    (RESIZE[settings.resizeMode] ?? RESIZE.original)(settings.resizeValue),
    COLOR[settings.colorSpace] ?? settings.colorSpace,
    `${count} photo${count === 1 ? "" : "s"}`
  ]
  return parts.join(" · ")
}
