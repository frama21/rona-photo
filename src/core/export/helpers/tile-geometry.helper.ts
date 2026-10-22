import { withCoverScale } from "@/core/render/helpers/cover-scale.helper"
import type { EditSettings } from "@/shared/entities/edit-settings"
import type { TileRect } from "@/core/render/types/tile.types"
import { EDGE_SAMPLES, SOURCE_FILTER_PX } from "@/core/export/constants/halo.constant"

/**
 * CPU port of the geometry pass's output→source mapping (crop window, post-crop zoom/pan, aspect squeeze, keystone,
 * straighten, flip, quarter-turn, lens distortion and chromatic aberration), mirroring the backend's uv convention.
 * @param u - Output x in [0,1] (left to right).
 * @param v - Output y in [0,1] (top to bottom).
 * @param settings - The develop settings.
 * @param srcAspect - Full source width / height.
 * @param bottomUp - True for WebGL2 (its uv space has y=0 at the bottom).
 * @returns The source uv (top-down) of the green, red and blue samples.
 */
export function outputToSourceUV(
  u: number,
  v: number,
  settings: EditSettings,
  srcAspect: number,
  bottomUp: boolean
): Array<[number, number]> {
  const g = settings.geometry
  const c = settings.crop
  const rect = c.enabled ? c.rect : { x: 0, y: 0, width: 1, height: 1 }
  const angle = ((g.rotate + (c.enabled ? c.angle : 0)) * Math.PI) / 180
  const turns = g.rotate90 / 90
  const lens = settings.lensProfile
  const distortion = lens.enabled ? lens.distortion / 100 : 0
  const caR = lens.enabled ? lens.caRed / 100 : 0
  const caB = lens.enabled ? lens.caBlue / 100 : 0

  // transformUV
  let px = u - 0.5
  let py = (bottomUp ? 1 - v : v) - 0.5
  const scale = Math.max(g.scale / 100, 0.01)
  px = px / scale - (g.xOffset / 100) * 0.5
  py = py / scale - (-g.yOffset / 100) * 0.5
  px *= 1 + (g.aspect / 100) * 0.5
  const wv = 1 + (g.vertical / 100) * py * 1.2
  const wh = 1 + (g.horizontal / 100) * px * 1.2
  px /= Math.max(wv, 0.1)
  py /= Math.max(wh, 0.1)
  const eff = turns === 1 || turns === 3 ? 1 / srcAspect : srcAspect
  const ax = px * eff
  const cs = Math.cos(angle)
  const sn = Math.sin(angle)
  px = (ax * cs - py * sn) / eff
  py = ax * sn + py * cs
  px *= g.flipH ? -1 : 1
  py *= g.flipV ? -1 : 1
  const winX = px + 0.5
  const winY = py + 0.5

  // Crop window → displayed frame → source (undo the quarter-turn)
  const dx = rect.x + winX * rect.width
  const dy = rect.y + (bottomUp ? 1 - winY : winY) * rect.height
  let sx = dx
  let sy = dy
  if (turns === 1) [sx, sy] = [dy, 1 - dx]
  else if (turns === 2) [sx, sy] = [1 - dx, 1 - dy]
  else if (turns === 3) [sx, sy] = [1 - dy, dx]

  // Lens distortion and chromatic aberration
  const cx = (sx - 0.5) * srcAspect
  const cy = sy - 0.5
  const r2 = cx * cx + cy * cy
  const k = 1 + distortion * 0.35 * r2
  const out: Array<[number, number]> = []
  for (const ca of [0, caR, caB]) {
    const m = k * (1 + ca * 0.006 * r2)
    out.push([(cx * m) / srcAspect + 0.5, cy * m + 0.5])
  }
  return out
}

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
