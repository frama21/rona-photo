import { THUMBNAIL_SIZES, PREVIEW_SIZES } from "@/app/config/app.config"

/**
 * Thumbnail sizes plus the preview, whose long edge follows the project's "Preview resolution" preference (Settings ▸
 * Performance).
 * @param previewResolution - Long edge of the preview in pixels.
 * @returns Name and maximum dimension of each size.
 */
export function sizesFor(previewResolution: number): Array<{ name: string; maxDimension: number }> {
  return [...THUMBNAIL_SIZES, ...PREVIEW_SIZES.map(s => ({ name: s.name, maxDimension: previewResolution }))]
}
