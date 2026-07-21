/**
 * Rasterizes brush-mask strokes into a grayscale canvas (white = masked).
 *
 * Each stroke is painted into its OWN buffer first, unioning overlapping stamps
 * with a `lighten` (max) blend so a single continuous stroke stays perfectly
 * even — it never darkens where the stamps overlap. Only then is the finished
 * stroke composited onto the mask at its flow strength. That is what makes the
 * brush feel natural like Lightroom: within one stroke the coverage is uniform,
 * and density builds up only across separate strokes/passes (PRD L3.5).
 */
import type { BrushMask, BrushStroke } from "@entities/mask"

type AnyCanvas = OffscreenCanvas | HTMLCanvasElement
type Ctx2D = OffscreenCanvasRenderingContext2D | CanvasRenderingContext2D

function makeCanvas(width: number, height: number): AnyCanvas {
  if (typeof OffscreenCanvas !== "undefined") return new OffscreenCanvas(width, height)
  const canvas = document.createElement("canvas")
  canvas.width = width
  canvas.height = height
  return canvas
}

/**
 * Builds a soft radial stamp gradient. `hardness` is the fraction of the radius
 * that stays fully opaque before the feather begins; the falloff carries an
 * extra mid stop to approximate a smoothstep curve rather than a hard linear
 * ramp, so edges look natural.
 */
function paintStamp(ctx: Ctx2D, x: number, y: number, radius: number, hardness: number): void {
  const gradient = ctx.createRadialGradient(x, y, radius * hardness, x, y, radius)
  gradient.addColorStop(0, "rgba(255,255,255,1)")
  if (hardness < 1) {
    gradient.addColorStop(hardness, "rgba(255,255,255,1)")
    // Smoothstep-ish midpoint between the solid core and the transparent edge.
    gradient.addColorStop(hardness + (1 - hardness) * 0.5, "rgba(255,255,255,0.5)")
  }
  gradient.addColorStop(1, "rgba(255,255,255,0)")
  ctx.fillStyle = gradient
  ctx.beginPath()
  ctx.arc(x, y, radius, 0, Math.PI * 2)
  ctx.fill()
}

function stampStroke(
  ctx: Ctx2D,
  buffer: AnyCanvas,
  bctx: Ctx2D,
  stroke: BrushStroke,
  width: number,
  height: number
): void {
  const pts = stroke.points
  if (pts.length === 0) return

  const radius = Math.max((stroke.size * width) / 2, 1.5)
  // feather 0 → near-hard edge (kept just under 1 for a 1px anti-aliased rim);
  // feather 100 → gradient straight from the centre.
  const hardness = Math.min(0.98, Math.max(0, 1 - stroke.feather / 100))
  const flow = Math.min(1, Math.max(stroke.flow / 100, 0.03))

  // 1) Paint the whole stroke into its buffer as an even union (max blend).
  bctx.clearRect(0, 0, width, height)
  bctx.globalCompositeOperation = "lighten"
  const step = Math.max(radius * 0.15, 1)
  let prev = { x: pts[0].x * width, y: pts[0].y * height }
  paintStamp(bctx, prev.x, prev.y, radius, hardness)
  for (let i = 1; i < pts.length; i++) {
    const cur = { x: pts[i].x * width, y: pts[i].y * height }
    const dist = Math.hypot(cur.x - prev.x, cur.y - prev.y)
    const steps = Math.max(1, Math.ceil(dist / step))
    for (let s = 1; s <= steps; s++) {
      const t = s / steps
      paintStamp(bctx, prev.x + (cur.x - prev.x) * t, prev.y + (cur.y - prev.y) * t, radius, hardness)
    }
    prev = cur
  }
  bctx.globalCompositeOperation = "source-over"

  // 2) Composite the finished stroke onto the mask once, at flow strength.
  ctx.globalCompositeOperation = stroke.erase ? "destination-out" : "source-over"
  ctx.globalAlpha = flow
  ctx.drawImage(buffer, 0, 0)
  ctx.globalAlpha = 1
  ctx.globalCompositeOperation = "source-over"
}

export function rasterizeBrushMask(mask: BrushMask, width: number, height: number): AnyCanvas {
  const canvas = makeCanvas(width, height)
  const ctx = canvas.getContext("2d", { willReadFrequently: false }) as Ctx2D
  ctx.clearRect(0, 0, width, height)
  if (mask.strokes.length === 0) return canvas

  // One reusable per-stroke buffer for the whole mask.
  const buffer = makeCanvas(width, height)
  const bctx = buffer.getContext("2d", { willReadFrequently: false }) as Ctx2D

  for (const stroke of mask.strokes) {
    stampStroke(ctx, buffer, bctx, stroke, width, height)
  }
  return canvas
}
