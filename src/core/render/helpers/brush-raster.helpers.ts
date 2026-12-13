/**
 * Rasterizes brush-mask strokes into a grayscale canvas (white = masked).
 *
 * Each stroke is built as circular "dabs" stamped along its drag path,
 * exactly as before (PRD L3.5 Brush Mask) — but a stroke's own dabs are
 * combined with MAX, not alpha-summed. A dab's own falloff already widens
 * correctly with Feather; the bug this fixes was that overlapping dabs
 * along one continuous stroke used to alpha-composite ("fill in") on top of
 * each other, collapsing the effective soft edge to a few pixels almost
 * independent of Feather. Max-combining a stroke's own dabs gives it one
 * clean, Feather-controlled edge width regardless of how densely dabs are
 * packed along the path.
 *
 * Separate strokes (separate mouse-down/up gestures) still alpha-accumulate
 * over each other via ordinary Porter-Duff over/erase, so painting the same
 * area in multiple low-Flow passes still builds up — Flow's documented
 * purpose (see the Flow slider's tooltip in widgets/masking-panel).
 */

import type { BrushMask, BrushStroke } from "@/shared/entities/masks"
import { makeCanvas } from "@/core/helpers"
import type { Vec2, StrokePatch } from "@/core/render/types/brush-raster.types"

/**
 * Dab centres along a stroke path in pixels: one at the start, then more spaced by `step`.
 * @param pts - The stroke's normalised points (non-empty).
 * @param width - Mask width in pixels.
 * @param height - Mask height in pixels.
 * @param step - Spacing between dabs in pixels.
 * @returns The dab centres.
 */
function dabCenters(pts: BrushStroke["points"], width: number, height: number, step: number): Vec2[] {
  const centers: Vec2[] = []
  let prev: Vec2 = { x: pts[0].x * width, y: pts[0].y * height }
  centers.push(prev)
  for (let i = 1; i < pts.length; i++) {
    const cur: Vec2 = { x: pts[i].x * width, y: pts[i].y * height }
    const dist = Math.hypot(cur.x - prev.x, cur.y - prev.y)
    const steps = Math.max(1, Math.floor(dist / step))
    for (let s = 1; s <= steps; s++) {
      const t = s / steps
      centers.push({ x: prev.x + (cur.x - prev.x) * t, y: prev.y + (cur.y - prev.y) * t })
    }
    prev = cur
  }
  return centers
}

/**
 * Max-combines one dab (full `peak` inside `innerR`, linear falloff to 0 at `outerR`) into a coverage patch.
 * @param data - The patch coverage (mutated).
 * @param w - Patch width.
 * @param h - Patch height.
 * @param lx - Dab centre x, patch-local.
 * @param ly - Dab centre y, patch-local.
 * @param dab - Inner/outer radius and peak coverage.
 */
function stampDab(
  data: Float32Array,
  w: number,
  h: number,
  lx: number,
  ly: number,
  dab: { innerR: number; outerR: number; peak: number }
): void {
  const { innerR, outerR, peak } = dab
  const dx0 = Math.max(0, Math.floor(lx - outerR))
  const dy0 = Math.max(0, Math.floor(ly - outerR))
  const dx1 = Math.min(w, Math.ceil(lx + outerR))
  const dy1 = Math.min(h, Math.ceil(ly + outerR))
  for (let py = dy0; py < dy1; py++) {
    const rowOff = py * w
    const ddy = py + 0.5 - ly
    for (let px = dx0; px < dx1; px++) {
      const ddx = px + 0.5 - lx
      const d = Math.hypot(ddx, ddy)
      if (d >= outerR) continue
      const v = d <= innerR ? peak : (peak * (outerR - d)) / (outerR - innerR)
      const idx = rowOff + px
      if (v > data[idx]) data[idx] = v
    }
  }
}

/**
 * Rasterizes one stroke's dabs into a small coverage buffer covering just
 * that stroke's own footprint, combining overlapping dabs with `Math.max`
 * (not addition) so a densely-sampled path never over-accumulates within
 * itself. Returns null for a stroke that touches nothing (no points, or
 * fully off-canvas).
 * @param stroke - The brush stroke (normalised points).
 * @param width - Mask width in pixels.
 * @param height - Mask height in pixels.
 * @returns The stroke's coverage patch, or null.
 */
export function rasterizeStrokeCoverage(stroke: BrushStroke, width: number, height: number): StrokePatch | null {
  const pts = stroke.points
  if (pts.length === 0) return null

  const radius = Math.max((stroke.size * width) / 2, 1.5)
  const hardness = 1 - stroke.feather / 100
  const innerR = radius * hardness * 0.9
  const outerR = radius
  const peak = Math.max(stroke.flow / 100, 0.05)

  // Dab centers along the path — same cadence as before (a dab at the
  // start, then more spaced by `step`): this fix is about how overlapping
  // dabs combine, not how densely they're placed.
  const centers = dabCenters(pts, width, height, Math.max(radius * 0.35, 1))

  let minX = Infinity
  let minY = Infinity
  let maxX = -Infinity
  let maxY = -Infinity
  for (const c of centers) {
    minX = Math.min(minX, c.x - outerR)
    maxX = Math.max(maxX, c.x + outerR)
    minY = Math.min(minY, c.y - outerR)
    maxY = Math.max(maxY, c.y + outerR)
  }
  const x0 = Math.max(0, Math.floor(minX))
  const y0 = Math.max(0, Math.floor(minY))
  const x1 = Math.min(width, Math.ceil(maxX))
  const y1 = Math.min(height, Math.ceil(maxY))
  const w = x1 - x0
  const h = y1 - y0
  if (w <= 0 || h <= 0) return null

  const data = new Float32Array(w * h)
  const dab = { innerR, outerR, peak }
  for (const c of centers) stampDab(data, w, h, c.x - x0, c.y - y0, dab)
  return { x0, y0, w, h, data }
}

/**
 * Folds one finished stroke's own coverage patch into the mask's running
 * master buffer via ordinary Porter-Duff "over" (paint) or "out" (erase) —
 * the same per-stroke compositing the mask already relied on, just applied
 * once per stroke against the now-correctly-maxed patch instead of once per
 * dab against a partially-summed one.
 * @param master - The mask's coverage buffer (mutated).
 * @param masterWidth - Its width in pixels.
 * @param patch - The stroke's coverage patch.
 * @param erase - Whether the stroke erases.
 */
export function compositeStrokePatch(
  master: Float32Array,
  masterWidth: number,
  patch: StrokePatch,
  erase: boolean
): void {
  for (let ly = 0; ly < patch.h; ly++) {
    const masterRow = (patch.y0 + ly) * masterWidth + patch.x0
    const patchRow = ly * patch.w
    for (let lx = 0; lx < patch.w; lx++) {
      const s = patch.data[patchRow + lx]
      const idx = masterRow + lx
      master[idx] = erase ? master[idx] * (1 - s) : s + master[idx] * (1 - s)
    }
  }
}

/**
 * Rasterises every stroke of a brush mask into a grayscale coverage canvas.
 * @param mask - The brush mask.
 * @param width - Canvas width in pixels.
 * @param height - Canvas height in pixels.
 * @returns The coverage canvas.
 */
export function rasterizeBrushMask(
  mask: BrushMask,
  width: number,
  height: number
): OffscreenCanvas | HTMLCanvasElement {
  // A brush mask only ever carries one scalar (coverage) per pixel — see the
  // bake step below — so strokes accumulate in a plain float buffer rather
  // than being drawn stroke-by-stroke on the canvas itself. That split is
  // what lets a stroke's own dabs combine with `Math.max`
  // (rasterizeStrokeCoverage) while separate strokes still alpha-accumulate
  // here (compositeStrokePatch), fixing the feather bug without touching
  // Flow's documented cross-stroke buildup behavior.
  const master = new Float32Array(width * height)
  for (const stroke of mask.strokes) {
    const patch = rasterizeStrokeCoverage(stroke, width, height)
    if (patch) compositeStrokePatch(master, width, patch, stroke.erase)
  }

  const canvas = makeCanvas(width, height)
  const ctx = canvas.getContext("2d") as OffscreenCanvasRenderingContext2D | CanvasRenderingContext2D
  // Both GPU backends read this canvas's RED channel as the coverage value
  // (matching how AI masks bake coverage into RGB with alpha pinned to 255
  // — see modules/develop/components/masking/api/ai-mask.ts's `segment`), so bake coverage
  // into RGB once here. No getImageData round-trip needed — createImageData
  // allocates fresh, since `master` (not the canvas) is the source of truth.
  const img = ctx.createImageData(width, height)
  const data = img.data
  for (let i = 0, p = 0; i < data.length; i += 4, p++) {
    const coverage = Math.round(master[p] * 255)
    data[i] = coverage
    data[i + 1] = coverage
    data[i + 2] = coverage
    data[i + 3] = 255
  }
  ctx.putImageData(img, 0, 0)
  return canvas
}
