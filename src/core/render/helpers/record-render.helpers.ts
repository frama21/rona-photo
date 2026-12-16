import type { ImageRecord } from "@/core/entities/image-record"
import type { EditSettings } from "@/core/entities/edit-settings"
import { croppedDimensions } from "./crop-math.helpers"
import type { RenderRecordOptions } from "@/core/render/types"

/**
 * Grain is procedural and seeded per image; Develop and export must use the
 * SAME seed or a grainy photo shows a different pattern once exported. This is
 * that single seed.
 * @param image - The photo.
 * @returns The grain seed.
 */
export function grainSeedFor(image: Pick<ImageRecord, "id">): number {
  return (image.id.codePointAt(0) ?? Number.NaN) + (image.id.codePointAt(3) ?? Number.NaN)
}

/**
 * Output size for a record's render, honoring crop and an optional cap.
 * @param bitmap - The source size.
 * @param settings - The develop settings.
 * @param opts - Crop and maximum size options.
 * @returns The output width and height.
 */
export function renderOutputSize(
  bitmap: { width: number; height: number },
  settings: EditSettings,
  opts: RenderRecordOptions
): { width: number; height: number } {
  const applyCrop = opts.applyCrop ?? true
  const dims = croppedDimensions(bitmap.width, bitmap.height, settings, applyCrop)
  const cap = opts.maxDim
  if (!cap || (dims.width <= cap && dims.height <= cap)) return dims
  const scale = cap / Math.max(dims.width, dims.height)
  return {
    width: Math.max(1, Math.round(dims.width * scale)),
    height: Math.max(1, Math.round(dims.height * scale))
  }
}

/**
 * The settings with the output-sharpening boost added (capped at 150), or the settings unchanged without one.
 * @param settings - The develop settings.
 * @param boost - Extra sharpening amount.
 * @returns The settings to render.
 */
export function boostedSettings(settings: EditSettings, boost: number | undefined): EditSettings {
  if (!boost) return settings
  return {
    ...settings,
    sharpening: { ...settings.sharpening, amount: Math.min(150, settings.sharpening.amount + boost) }
  }
}
