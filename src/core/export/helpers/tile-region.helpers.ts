import { withCoverScale } from "@/core/render/helpers/cover-scale.helpers"
import type { EditSettings } from "@/shared/entities/edit-settings"
import type { TileRect } from "@/core/render/types/tile.types"
import { EDGE_SAMPLES, SOURCE_FILTER_PX } from "@/core/export/constants/halo.constants"
import { outputToSourceUV } from "@/core/export/helpers/tile-geometry.helpers"

/**
 * The source pixels a tile of the output reads: the output rectangle's edges (and a coarse interior grid) mapped
 * back through the geometry, bounded, and widened by the bilinear footprint. Sampling the edges, not only the
 * corners, keeps barrel/pincushion distortion inside the box.
 * @param rect - The tile in output pixels (top-down), halo included.
 * @param outputWidth - Full output width.
 * @param outputHeight - Full output height.
 * @param sourceWidth - Full source width.
 * @param sourceHeight - Full source height.
 * @param settings - The develop settings.
 * @param bottomUp - The backend's uv convention.
 * @returns The source rectangle, clamped to the image (at least 1×1).
 */
export function sourceRegionForTile(
  rect: TileRect,
  outputWidth: number,
  outputHeight: number,
  sourceWidth: number,
  sourceHeight: number,
  settings: EditSettings,
  bottomUp: boolean
): TileRect {
  const aspect = sourceWidth / Math.max(sourceHeight, 1)
  const effective = withCoverScale(settings, aspect, true) // the zoom the renderer adds so no black edge shows
  let x0 = Infinity
  let y0 = Infinity
  let x1 = -Infinity
  let y1 = -Infinity
  const n = EDGE_SAMPLES
  for (let j = 0; j <= n; j++) {
    for (let i = 0; i <= n; i++) {
      // Every edge sample, plus every 4th interior sample as a guard against non-monotonic keystone.
      const edge = i === 0 || j === 0 || i === n || j === n
      if (!edge && (i % 4 !== 0 || j % 4 !== 0)) continue
      const u = (rect.x + (rect.width * i) / n) / outputWidth
      const v = (rect.y + (rect.height * j) / n) / outputHeight
      for (const [su, sv] of outputToSourceUV(u, v, effective, aspect, bottomUp)) {
        x0 = Math.min(x0, su * sourceWidth)
        y0 = Math.min(y0, sv * sourceHeight)
        x1 = Math.max(x1, su * sourceWidth)
        y1 = Math.max(y1, sv * sourceHeight)
      }
    }
  }
  // Tile samples sit at pixel edges, one output pixel spans up to (source/output) source pixels.
  const pad = SOURCE_FILTER_PX + Math.ceil(Math.max(sourceWidth / outputWidth, sourceHeight / outputHeight) * 2)
  const rx0 = Math.min(sourceWidth - 1, Math.max(0, Math.floor(x0) - pad))
  const ry0 = Math.min(sourceHeight - 1, Math.max(0, Math.floor(y0) - pad))
  const rx1 = Math.max(rx0 + 1, Math.min(sourceWidth, Math.ceil(x1) + pad))
  const ry1 = Math.max(ry0 + 1, Math.min(sourceHeight, Math.ceil(y1) + pad))
  return { x: rx0, y: ry0, width: rx1 - rx0, height: ry1 - ry0 }
}
