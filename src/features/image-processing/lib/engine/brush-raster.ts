/**
 * Rasterizes brush-mask strokes into a grayscale canvas (white = masked).
 * Strokes are stamped as radial-gradient circles along each polyline so
 * feather and flow behave like a real airbrush (PRD L3.5 Brush Mask).
 */
import type { BrushMask, BrushStroke } from "@entities/mask"

function makeCanvas(width: number, height: number): OffscreenCanvas | HTMLCanvasElement {
  if (typeof OffscreenCanvas !== "undefined") return new OffscreenCanvas(width, height)
  const canvas = document.createElement("canvas")
  canvas.width = width
  canvas.height = height
  return canvas
}

function stampStroke(
  ctx: OffscreenCanvasRenderingContext2D | CanvasRenderingContext2D,
  stroke: BrushStroke,
  width: number,
  height: number
): void {
  const radius = Math.max((stroke.size * width) / 2, 1.5)
  const hardness = 1 - stroke.feather / 100
  const alpha = Math.max(stroke.flow / 100, 0.05)
  ctx.globalCompositeOperation = stroke.erase ? "destination-out" : "source-over"

  const stamp = (x: number, y: number) => {
    const gradient = ctx.createRadialGradient(x, y, radius * hardness * 0.9, x, y, radius)
    gradient.addColorStop(0, `rgba(255,255,255,${alpha})`)
    gradient.addColorStop(1, "rgba(255,255,255,0)")
    ctx.fillStyle = gradient
    ctx.beginPath()
    ctx.arc(x, y, radius, 0, Math.PI * 2)
    ctx.fill()
  }

  const pts = stroke.points
  if (pts.length === 0) return
  let prev = { x: pts[0].x * width, y: pts[0].y * height }
  stamp(prev.x, prev.y)
  const step = Math.max(radius * 0.35, 1)
  for (let i = 1; i < pts.length; i++) {
    const cur = { x: pts[i].x * width, y: pts[i].y * height }
    const dist = Math.hypot(cur.x - prev.x, cur.y - prev.y)
    const steps = Math.max(1, Math.floor(dist / step))
    for (let s = 1; s <= steps; s++) {
      const t = s / steps
      stamp(prev.x + (cur.x - prev.x) * t, prev.y + (cur.y - prev.y) * t)
    }
    prev = cur
  }
}

export function rasterizeBrushMask(
  mask: BrushMask,
  width: number,
  height: number
): OffscreenCanvas | HTMLCanvasElement {
  const canvas = makeCanvas(width, height)
  const ctx = canvas.getContext("2d", { willReadFrequently: false }) as
    OffscreenCanvasRenderingContext2D | CanvasRenderingContext2D
  ctx.clearRect(0, 0, width, height)
  for (const stroke of mask.strokes) {
    stampStroke(ctx, stroke, width, height)
  }
  return canvas
}
