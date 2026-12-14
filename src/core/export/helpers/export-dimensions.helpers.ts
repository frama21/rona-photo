import type { ExportSettings } from "@/shared/entities/preset"

/**
 * Output size for the chosen resize mode (long edge, short edge, width, height or megapixels), never upscaling.
 * @param cropW - Cropped width in pixels.
 * @param cropH - Cropped height in pixels.
 * @param settings - The export settings.
 * @returns The output width and height.
 */
export function targetDimensions(
  cropW: number,
  cropH: number,
  settings: ExportSettings
): { width: number; height: number } {
  const aspect = cropW / cropH
  const v = Math.max(settings.resizeValue, 16)
  let width = cropW
  let height = cropH

  switch (settings.resizeMode) {
    case "original":
      break
    case "long-edge":
      if (aspect >= 1) {
        width = v
        height = Math.round(v / aspect)
      } else {
        height = v
        width = Math.round(v * aspect)
      }
      break
    case "short-edge":
      if (aspect >= 1) {
        height = v
        width = Math.round(v * aspect)
      } else {
        width = v
        height = Math.round(v / aspect)
      }
      break
    case "width":
      width = v
      height = Math.round(v / aspect)
      break
    case "height":
      height = v
      width = Math.round(v * aspect)
      break
    case "megapixels": {
      const targetPx = (v / 100) * 1_000_000
      const scale = Math.sqrt(targetPx / (cropW * cropH))
      width = Math.round(cropW * scale)
      height = Math.round(cropH * scale)
      break
    }
  }
  // Never upscale beyond source unless explicitly using megapixels mode
  if (settings.resizeMode !== "megapixels" && (width > cropW || height > cropH)) {
    width = cropW
    height = cropH
  }
  return { width: Math.max(1, width), height: Math.max(1, height) }
}
