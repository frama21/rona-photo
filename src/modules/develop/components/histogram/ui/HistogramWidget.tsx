import { labelOf } from "../../../helpers/labels.helper"
import { useEffect, useId, useMemo, useRef, useState } from "react"
import { Triangle } from "lucide-react"
import { useHistogram } from "../../../pipeline"
import { summarizeHistogram } from "@/core/render/helpers/histogram.helper"
import type { ChannelFlags, HistogramData } from "@/core/render/types/histogram.types"
import { describeHistogram } from "../helpers/describe-histogram.helper"
import { Tooltip, TooltipContent, TooltipTrigger } from "@/shared/components/ui"
import { cn } from "@/shared/helpers/cn.helper"
import { ExifReadout } from "./ExifReadout"
import { HistogramZones } from "./HistogramZones"
import { useT } from "@/shared/i18n"
import { useEditorStore } from "../../../stores/editor.store"

/**
 * Channel colors are canvas-only (allowed exception): the CSP-of-theme rule
 * applies to DOM styling; canvas pixels need literal colors.
 *
 * Lightroom-style layering: each channel is a translucent *pure primary* fill,
 * composited additively (`lighter`), so overlaps mix like light — R+G olive/
 * yellow, R+B magenta, G+B cyan, and all three an even neutral gray (equal
 * R=G=B) — then a thin bright outline per channel on top.
 */
const CHANNELS: Array<{ key: "r" | "g" | "b"; fill: string; line: string }> = [
  { key: "r", fill: "rgba(255, 0, 0, 0.4)", line: "rgba(255, 82, 82, 0.95)" },
  { key: "g", fill: "rgba(0, 255, 0, 0.4)", line: "rgba(96, 230, 96, 0.95)" },
  { key: "b", fill: "rgba(0, 0, 255, 0.4)", line: "rgba(80, 110, 255, 0.95)" }
]
const LINE_WIDTH = 1.5
/** Moving-average radius: enough to settle single-bin noise, not flatten peaks. */
const SMOOTH_RADIUS = 2
/** Peaks stop just short of the top edge, as in Lightroom. */
const HEADROOM = 0.08

interface Point {
  x: number
  y: number
}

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
  // Linear, like Lightroom: bar height is proportional to pixel count, so a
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
  const last = points[points.length - 1]
  ctx.lineTo(last.x, last.y)
}

/**
 * Draws the histogram: additive RGB fills with outlines, on a HiDPI-aware canvas.
 * @param canvas - The canvas.
 * @param data - The histogram.
 */
function draw(canvas: HTMLCanvasElement, data: HistogramData): void {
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

  // R/G/B fills (RGB is the primary histogram, not luma), each closed along the
  // baseline. `lighter` adds the channels like light — the browser's own color
  // math, not a hand-made overlap table.
  ctx.globalCompositeOperation = "lighter"
  curves.forEach((points, i) => {
    ctx.beginPath()
    ctx.moveTo(0, h)
    traceCurve(ctx, points)
    ctx.lineTo(w, h)
    ctx.closePath()
    ctx.fillStyle = CHANNELS[i].fill
    ctx.fill()
  })

  // Thin bright outline per channel; where outlines coincide they add up too.
  ctx.lineWidth = LINE_WIDTH
  curves.forEach((points, i) => {
    ctx.beginPath()
    ctx.moveTo(points[0].x, points[0].y)
    traceCurve(ctx, points)
    ctx.strokeStyle = CHANNELS[i].line
    ctx.stroke()
  })
  ctx.globalCompositeOperation = "source-over"
}

/**
 * Which channel names clipped, e.g. "Red, Blue" — empty when none did.
 * @param channels - Which channels clipped.
 * @param t - The translate function.
 * @returns The channel names.
 */
function clippedChannelNames(channels: ChannelFlags, t: ReturnType<typeof useT>): string {
  const names: string[] = []
  if (channels.r) names.push(t("develop.histogram-widget.channel-red"))
  if (channels.g) names.push(t("develop.histogram-widget.channel-green"))
  if (channels.b) names.push(t("develop.histogram-widget.channel-blue"))
  return names.join(", ")
}

function ClippingIndicator(props: {
  channels: ChannelFlags
  side: "left" | "right"
  label: string
}): React.JSX.Element {
  const t = useT()
  const { channels, side, label } = props
  const lit = channels.r || channels.g || channels.b
  const names = lit ? clippedChannelNames(channels, t) : ""
  return (
    <Tooltip>
      <TooltipTrigger
        render={
          <span
            aria-label={names ? `${label}: ${names}` : label}
            role="img"
            className={cn(
              "absolute top-1 inline-flex",
              side === "left" ? "left-1" : "right-1",
              lit ? "text-status-warning" : "text-muted-foreground/30"
            )}
          >
            <Triangle className="h-2.5 w-2.5" fill="currentColor" aria-hidden="true" />
          </span>
        }
      />
      <TooltipContent side="bottom" className="text-xs">
        {names ? `${label}: ${names}` : label}
      </TooltipContent>
    </Tooltip>
  )
}

/**
 * Drag zones (UID §6.2 "drag to adjust exposure"), left to right across the
 * tonal range, exactly as Lightroom splits its histogram. Grabbing the part of
 * the curve you want to move is faster than finding the matching slider, and
 * the end zones are how the black and white points get set.
 *
 * `range` is how far a full-width drag travels, in the slider's own units.
 */
const DRAG_ZONES: Array<{ path: string; label: string; min: number; max: number; range: number }> = [
  { path: "blacks", label: "Blacks", min: -100, max: 100, range: 200 },
  { path: "shadows", label: "Shadows", min: -100, max: 100, range: 200 },
  { path: "exposure", label: "Exposure", min: -5, max: 5, range: 8 },
  { path: "highlights", label: "Highlights", min: -100, max: 100, range: 200 },
  { path: "whites", label: "Whites", min: -100, max: 100, range: 200 }
]

interface HistogramDrag {
  zone: (typeof DRAG_ZONES)[number]
  startX: number
  startValue: number
  width: number
  moved: boolean
}

/**
 * The tone zone (Blacks … Whites) under a horizontal position.
 * @param fraction - Position across the histogram, 0-1.
 * @returns The zone.
 */
function zoneAt(fraction: number): (typeof DRAG_ZONES)[number] {
  const index = Math.min(DRAG_ZONES.length - 1, Math.max(0, Math.floor(fraction * DRAG_ZONES.length)))
  return DRAG_ZONES[index]
}

export function HistogramWidget(props: {
  className?: string
  /** Mobile mini-histogram: shorter, and no desktop-only hover zone overlay. */
  compact?: boolean
}): React.JSX.Element {
  const t = useT()

  const { className, compact } = props
  const data = useHistogram()
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const dragRef = useRef<HistogramDrag | null>(null)
  const [hoverZone, setHoverZone] = useState<string | null>(null)
  const summaryId = useId()
  const summary = useMemo(
    () =>
      data ? describeHistogram(summarizeHistogram(data), t) : t("develop.histogram-widget.no-histogram-data"),
    [data, t]
  )

  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas || !data) return
    draw(canvas, data)

    // Redraw on container resize and devicePixelRatio changes
    const observer = new ResizeObserver(() => draw(canvas, data))
    observer.observe(canvas)
    const mq = window.matchMedia(`(resolution: ${window.devicePixelRatio}dppx)`)
    /**
     * Redraws when the device pixel ratio changes.
     * @returns Nothing.
     */
    const onDprChange = (): void => draw(canvas, data)
    mq.addEventListener("change", onDprChange)
    return () => {
      observer.disconnect()
      mq.removeEventListener("change", onDprChange)
    }
  }, [data])

  /**
   * The zone under the pointer.
   * @param e - The pointer event.
   * @returns The element's rect and the zone.
   */
  const zoneFor = (e: React.PointerEvent<HTMLDivElement>) => {
    const rect = e.currentTarget.getBoundingClientRect()
    return {
      rect,
      zone: zoneAt(rect.width > 0 ? (e.clientX - rect.left) / rect.width : 0)
    }
  }

  /**
   * Starts dragging the zone's slider from its current value.
   * @param e - The pointer event.
   */
  const onPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.button !== 0 || !data) return
    const { rect, zone } = zoneFor(e)
    const editor = useEditorStore.getState()
    if (!editor.editingImageId) return
    const startValue = editor.editSettings[zone.path as "exposure"]
    dragRef.current = { zone, startX: e.clientX, startValue, width: rect.width, moved: false }
    e.currentTarget.setPointerCapture(e.pointerId)
  }

  /**
   * Shows the hovered zone, or changes its slider while dragging.
   * @param e - The pointer event.
   */
  const onPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const drag = dragRef.current
    if (!drag) {
      setHoverZone(zoneFor(e).zone.label)
      return
    }
    const delta = ((e.clientX - drag.startX) / Math.max(drag.width, 1)) * drag.zone.range
    const next = Math.min(drag.zone.max, Math.max(drag.zone.min, drag.startValue + delta))
    if (next === drag.startValue && !drag.moved) return
    drag.moved = true
    useEditorStore.getState().setAdjustment(drag.zone.path, next)
  }

  /** Ends a drag, committing it when the value changed. */
  const onPointerUp = () => {
    const drag = dragRef.current
    dragRef.current = null
    // A click with no movement changed nothing — don't litter the history.
    if (drag?.moved) useEditorStore.getState().commitHistory(drag.zone.label)
  }

  return (
    <div className={cn("flex flex-col overflow-hidden rounded-md", className)}>
      <div
        className={cn("relative w-full shrink-0 overflow-hidden bg-canvas", compact ? "h-12" : "h-30")}
        aria-label={t("develop.histogram-widget.histogram")}
        role="group"
        aria-describedby={summaryId}
      >
        <p id={summaryId} className="sr-only">
          {summary}
        </p>
        {data ? (
          <>
            <canvas ref={canvasRef} className="h-full w-full" />
            {/* Pointer shortcut for the Light panel's sliders (UID §6.2). The pointer layer itself is hidden from
                assistive tech; the same five zones are keyboard-operable sliders in <HistogramZones /> below. */}
            <div
              aria-hidden
              className="absolute inset-0 cursor-ew-resize touch-none"
              onPointerDown={onPointerDown}
              onPointerMove={onPointerMove}
              onPointerUp={onPointerUp}
              onPointerCancel={onPointerUp}
              onPointerLeave={() => setHoverZone(null)}
            />
            {/* Desktop hover: reveal the five tonal drag zones (Blacks · Shadows ·
                Exposure · Highlights · Whites) so it's clear which part of the
                curve each drag moves. Hidden on the compact mobile histogram. */}
            {!compact && hoverZone && (
              <div aria-hidden className="pointer-events-none absolute inset-0 flex">
                {DRAG_ZONES.map((z, i) => (
                  <div
                    key={z.path}
                    className={cn(
                      "relative flex flex-1 items-end justify-center",
                      i > 0 && "border-l border-foreground/15",
                      z.label === hoverZone && "bg-foreground/10"
                    )}
                  >
                    <span
                      className={cn(
                        "mb-1 rounded-sm px-1 text-xs leading-none",
                        z.label === hoverZone
                          ? "bg-toolbar/90 font-medium text-foreground"
                          : "text-muted-foreground"
                      )}
                    >
                      {labelOf(t, z.label)}
                    </span>
                  </div>
                ))}
              </div>
            )}
            <HistogramZones />
            <ClippingIndicator
              channels={data.clippedShadowsChannels}
              side="left"
              label={t("develop.histogram-widget.shadow-clipping")}
            />
            <ClippingIndicator
              channels={data.clippedHighlightsChannels}
              side="right"
              label={t("develop.histogram-widget.highlight-clipping")}
            />
          </>
        ) : (
          <div className="flex h-full w-full items-center justify-center">
            <span className="text-xs text-muted-foreground">
              {t("develop.histogram-widget.no-histogram-data")}
            </span>
          </div>
        )}
      </div>
      <ExifReadout className="shrink-0 px-1.5 py-1" />
    </div>
  )
}
