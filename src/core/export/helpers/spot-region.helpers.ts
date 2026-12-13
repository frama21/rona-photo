import type { RetouchSpot } from "@/shared/entities/edit-settings"
import type { PixelRect } from "@/core/export/types/source-tile-cache.types"

/**
 * The source pixels one retouch spot reads or writes: its donor and destination squares, plus a small margin for the
 * bilinear `drawImage` resampling of sub-pixel positions, clamped to the image. Baking a spot on just this region
 * gives the same pixels as baking it on the full image.
 * @param spot - The spot (positions and radius relative to the full image).
 * @param width - Full image width.
 * @param height - Full image height.
 * @returns The rectangle, or null when it lies outside the image.
 */
export function spotRegion(spot: RetouchSpot, width: number, height: number): PixelRect | null {
  const radius = Math.max(spot.radius * width, 2)
  const margin = 2
  const points =
    spot.mode === "redeye"
      ? [[spot.dstX, spot.dstY]]
      : [
          [spot.srcX, spot.srcY],
          [spot.dstX, spot.dstY]
        ]
  let x0 = Infinity
  let y0 = Infinity
  let x1 = -Infinity
  let y1 = -Infinity
  for (const [px, py] of points) {
    x0 = Math.min(x0, Math.floor(px * width - radius) - margin)
    y0 = Math.min(y0, Math.floor(py * height - radius) - margin)
    x1 = Math.max(x1, Math.ceil(px * width + radius) + margin)
    y1 = Math.max(y1, Math.ceil(py * height + radius) + margin)
  }
  x0 = Math.max(0, x0)
  y0 = Math.max(0, y0)
  x1 = Math.min(width, x1)
  y1 = Math.min(height, y1)
  if (x1 <= x0 || y1 <= y0) return null
  return { x: x0, y: y0, width: x1 - x0, height: y1 - y0 }
}
