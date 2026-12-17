import type { Point } from "@/features/develop/components/histogram/types"
import {
  AREA_OPACITY,
  CHANNELS,
  DRAG_ZONES,
  HEADROOM,
  SMOOTH_RADIUS
} from "@/features/develop/components/histogram/constants"
import type { ChannelFlags, HistogramData } from "@/core/render"
import { useT } from "@/shared/i18n"

/**
 * Moving average — single-bin noise is what made the curve look frayed.
 * @param bins - The histogram bins.
 * @param radius - Bins on each side to average.
 * @returns The smoothed bins.
 */
function smoothBins(bins: Uint32Array, radius: number): Float32Array {
  const out = new Float32Array(256)
  for (let i = 0; i < 256; i++) {
    let sum = 0
    let n = 0
    for (let k = -radius; k <= radius; k++) {
      const j = i + k
      if (j < 0 || j > 255) continue
      sum += bins[j]
      n++
    }
    out[i] = sum / n
  }
  return out
}

/**
 * Canvas points of a channel's curve.
 * @param bins - The channel's bins.
 * @param max - The count mapped to full height.
 * @param w - Canvas width.
 * @param h - Canvas height.
 * @returns The points.
 */
function curvePoints(bins: Uint32Array, max: number, w: number, h: number): Point[] {
  const smooth = smoothBins(bins, SMOOTH_RADIUS)
  // Linear: bar height is proportional to pixel count, so a
  // peak reads as a peak and a sparse tail sits near the floor. `maxCount`
  // ignores the 0/255 bins, so a clipping spike there clamps at full height
  // instead of flattening everything else — the clipping triangles flag it.
  const usable = h * (1 - HEADROOM)
  const points: Point[] = []
  for (let i = 0; i < 256; i++) {
    const y = h - Math.min(1, smooth[i] / max) * usable
    points.push({ x: (i / 255) * w, y })
  }
  return points
}

/**
 * Rounded curve through the points (quadratic segments via midpoints). Only
 * extends the current subpath — never `moveTo` here: that would start a new
 * subpath and `closePath()` would then close the fill along a diagonal back to
 * the curve's first point instead of along the baseline.
 * @param ctx - The canvas context.
 * @param points - The curve's points.
 */
function traceCurve(ctx: CanvasRenderingContext2D, points: Point[]): void {
  ctx.lineTo(points[0].x, points[0].y)
  for (let i = 1; i < points.length - 1; i++) {
    const mid = {
      x: (points[i].x + points[i + 1].x) / 2,
      y: (points[i].y + points[i + 1].y) / 2
    }
    ctx.quadraticCurveTo(points[i].x, points[i].y, mid.x, mid.y)
  }
  const last = points.at(-1)!
  ctx.lineTo(last.x, last.y)
}

/**
 * Draws the histogram: additive RGB fills with outlines, on a HiDPI-aware canvas.
 * @param canvas - The canvas.
 * @param data - The histogram.
 */
export function draw(canvas: HTMLCanvasElement, data: HistogramData): void {
  const dpr = window.devicePixelRatio || 1
  const cssW = canvas.clientWidth
  const cssH = canvas.clientHeight
  if (cssW === 0 || cssH === 0) return
  const pxW = Math.round(cssW * dpr)
  const pxH = Math.round(cssH * dpr)
  if (canvas.width !== pxW || canvas.height !== pxH) {
    canvas.width = pxW
    canvas.height = pxH
  }
  const ctx = canvas.getContext("2d")
  if (!ctx) return
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
  // Draw against the *rounded* backing-store size (in CSS px), not the raw
  // clientWidth/Height — otherwise a non-integer cssH*dpr leaves the curve
  // and backing store disagreeing by a sub-pixel amount, lifting the curve
  // off the bottom edge.
  const w = pxW / dpr
  const h = pxH / dpr
  ctx.clearRect(0, 0, w, h)

  const max = Math.max(1, data.maxCount)
  ctx.lineJoin = "round"
  ctx.lineCap = "round"

  const curves = CHANNELS.map(({ key }) => curvePoints(data[key], max, w, h))

  // R/G/B areas (RGB is the primary histogram, not luma), each closed along the baseline: semi-transparent and blended
  // with `screen`, so where channels overlap they lighten like light does. No outlines, no axes (design guide).
  const style = getComputedStyle(canvas)
  ctx.globalCompositeOperation = "screen"
  ctx.globalAlpha = AREA_OPACITY
  curves.forEach((points, i) => {
    ctx.beginPath()
    ctx.moveTo(0, h)
    traceCurve(ctx, points)
    ctx.lineTo(w, h)
    ctx.closePath()
    ctx.fillStyle = style.getPropertyValue(CHANNELS[i].token).trim()
    ctx.fill()
  })
  ctx.globalAlpha = 1
  ctx.globalCompositeOperation = "source-over"
}

/**
 * Which channel names clipped, e.g. "Red, Blue" — empty when none did.
 * @param channels - Which channels clipped.
 * @param t - The translate function.
 * @returns The channel names.
 */
export function clippedChannelNames(channels: ChannelFlags, t: ReturnType<typeof useT>): string {
  const names: string[] = []
  if (channels.r) names.push(t("develop.histogram-widget.channel-red"))
  if (channels.g) names.push(t("develop.histogram-widget.channel-green"))
  if (channels.b) names.push(t("develop.histogram-widget.channel-blue"))
  return names.join(", ")
}

/**
 * The tone zone (Blacks … Whites) under a horizontal position.
 * @param fraction - Position across the histogram, 0-1.
 * @returns The zone.
 */
export function zoneAt(fraction: number): (typeof DRAG_ZONES)[number] {
  const index = Math.min(DRAG_ZONES.length - 1, Math.max(0, Math.floor(fraction * DRAG_ZONES.length)))
  return DRAG_ZONES[index]
}

/**
 * Where a zone's name sits: the end zones pin it to the box's edge so it is never clipped.
 * @param index - The zone's position.
 * @param count - How many zones there are.
 * @returns The flex justify class.
 */
export function zoneJustify(index: number, count: number): string {
  if (index === 0) return "justify-start"
  return index === count - 1 ? "justify-end" : "justify-center"
}
