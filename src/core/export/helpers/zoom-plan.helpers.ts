import { ZOOM_MAX_TILES, ZOOM_TILE_MARGIN, ZOOM_TILE_PX } from "@/core/export/constants/zoom-tiles.constants"
import { computeHaloPx } from "@/core/export/helpers/halo.helpers"
import { detailScaleFor } from "@/core/render/helpers/detail-scale.helpers"
import type { EditSettings, RetouchSpot } from "@/shared/entities/edit-settings"
import type { TileRect } from "@/core/render/types/tile.types"
import type { ZoomPlan, ZoomViewport } from "@/core/export/types/zoom-tiles.types"

/**
 * The tiles to render for what the viewer shows. The output scale is the display size in device pixels, never above the
 * photo's own (so 100 % and beyond is the photo's full resolution); tiles lie on a fixed grid of that output, so
 * panning reuses them. The grid covers the visible part plus half a tile, ordered from the view centre outwards.
 * @param view - Display size, container size and pan, in CSS pixels.
 * @param fullWidth - The photo's cropped width at full resolution.
 * @param fullHeight - The photo's cropped height at full resolution.
 * @param dpr - Device pixels per CSS pixel.
 * @param tilePx - Tile edge in output pixels.
 * @returns The plan, or null when there is nothing to show.
 */
export function planZoomTiles(
  view: ZoomViewport,
  fullWidth: number,
  fullHeight: number,
  dpr: number,
  tilePx = ZOOM_TILE_PX
): ZoomPlan | null {
  const { dispW, dispH, containerW, containerH, panX, panY } = view
  if (dispW <= 0 || dispH <= 0 || containerW <= 0 || containerH <= 0 || fullWidth <= 0 || fullHeight <= 0)
    return null
  const outputWidth = Math.max(1, Math.min(fullWidth, Math.ceil(dispW * dpr)))
  const outputHeight = Math.max(1, Math.round((fullHeight * outputWidth) / fullWidth))
  const kx = outputWidth / dispW
  const ky = outputHeight / dispH
  // The container's edges in the frame's display coordinates (the frame is centred, then moved by the pan).
  const left = (dispW - containerW) / 2 - panX
  const top = (dispH - containerH) / 2 - panY
  const x0 = Math.max(0, left * kx)
  const y0 = Math.max(0, top * ky)
  const x1 = Math.min(outputWidth, (left + containerW) * kx)
  const y1 = Math.min(outputHeight, (top + containerH) * ky)
  if (x1 <= x0 || y1 <= y0) return null
  const visible = { x: x0, y: y0, width: x1 - x0, height: y1 - y0 }
  const margin = tilePx * ZOOM_TILE_MARGIN
  const tx0 = Math.floor(Math.max(0, x0 - margin) / tilePx)
  const ty0 = Math.floor(Math.max(0, y0 - margin) / tilePx)
  const tx1 = Math.ceil(Math.min(outputWidth, x1 + margin) / tilePx)
  const ty1 = Math.ceil(Math.min(outputHeight, y1 + margin) / tilePx)
  const cx = (x0 + x1) / 2
  const cy = (y0 + y1) / 2
  const tiles: TileRect[] = []
  for (let ty = ty0; ty < ty1; ty++) {
    for (let tx = tx0; tx < tx1; tx++) {
      const x = tx * tilePx
      const y = ty * tilePx
      tiles.push({ x, y, width: Math.min(tilePx, outputWidth - x), height: Math.min(tilePx, outputHeight - y) })
    }
  }
  /**
   * Distance of a tile's centre from the view's.
   * @param t - The tile.
   * @returns The distance.
   */
  const dist = (t: TileRect): number => Math.hypot(t.x + t.width / 2 - cx, t.y + t.height / 2 - cy)
  tiles.sort((a, b) => dist(a) - dist(b))
  return { outputWidth, outputHeight, tilePerCss: kx, visible, tiles: tiles.slice(0, ZOOM_MAX_TILES) }
}

/**
 * The halo of a zoom render: the export's rule (ADR-0026) for the detail scale this output size gives (ADR-0049).
 * @param settings - The develop settings.
 * @param output - The frame's size at this zoom.
 * @param source - The decoded source's size.
 * @param fullLongEdge - Long edge of the uncropped original.
 * @returns The halo in output pixels.
 */
export function zoomHaloPx(
  settings: EditSettings,
  output: { width: number; height: number },
  source: { width: number; height: number },
  fullLongEdge: number | undefined
): number {
  return computeHaloPx(settings, detailScaleFor(output, source, settings, true, fullLongEdge))
}

/**
 * The key of one tile in the viewer's cache: the output scale and the tile's origin.
 * @param outputWidth - The frame width the tile belongs to.
 * @param tile - The tile.
 * @returns The key.
 */
export function zoomTileKey(outputWidth: number, tile: TileRect): string {
  return `${outputWidth}:${tile.x},${tile.y}`
}

/**
 * Whether the spots already baked are the start of the wanted ones, so only the new ones need baking.
 * @param baked - Spots in the cache.
 * @param wanted - Spots the settings have now.
 * @returns True when `wanted` only adds spots.
 */
export function onlyAddsSpots(baked: RetouchSpot[], wanted: RetouchSpot[]): boolean {
  return baked.length <= wanted.length && baked.every((s, i) => JSON.stringify(s) === JSON.stringify(wanted[i]))
}
