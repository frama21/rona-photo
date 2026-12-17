import type { EditSettings } from "@/core/entities/edit-settings"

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
 * Whether the settings move pixels in any way other than by cropping.
 * @param settings - The develop settings.
 * @returns True when the geometry pass would do something.
 */
export function hasGeometry({ geometry: g, crop, lensProfile: lens }: EditSettings): boolean {
  const moved = [g.rotate, g.rotate90, g.vertical, g.horizontal, g.aspect, g.xOffset, g.yOffset, g.scale - 100]
  if (crop.enabled) moved.push(crop.angle)
  if (lens.enabled) moved.push(lens.distortion, lens.caRed, lens.caBlue)
  return g.flipH || g.flipV || moved.some(v => v !== 0)
}
