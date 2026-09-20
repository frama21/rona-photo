import { labelOf } from "../../lib/labels"
import { useEffect, useId, useMemo, useRef, useState } from "react"
import { Triangle } from "lucide-react"
import { useAppStore } from "@shared/store"
import { useHistogram } from "../../pipeline"
import { summarizeHistogram, type HistogramData } from "@engine/render/histogram"
import { describeHistogram } from "../lib/describe-histogram"
import { Tooltip, TooltipContent, TooltipTrigger } from "@shared/ui"
import { cn } from "@shared/lib/cn"
import { ExifReadout } from "./ExifReadout"
import { HistogramZones } from "./HistogramZones"
import { useT } from "@shared/i18n"

/**
 * Channel colors are canvas-only (allowed exception): the CSP-of-theme rule
 * applies to DOM styling; canvas pixels need literal colors.
 */
const CHANNELS: Array<{ key: "r" | "g" | "b"; color: string }> = [
  { key: "r", color: "#f87171" },
  { key: "g", color: "#4ade80" },
  { key: "b", color: "#60a5fa" }
]
const LUMA_FILL = "rgba(148, 163, 184, 0.55)"
const LINE_WIDTH = 2
/** Moving-average radius: enough to settle single-bin noise, not flatten peaks. */
const SMOOTH_RADIUS = 2

interface Point {
  x: number
  y: number
}

/** Moving average — single-bin noise is what made the curve look frayed. */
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

function curvePoints(bins: Uint32Array, max: number, w: number, h: number): Point[] {
  const smooth = smoothBins(bins, SMOOTH_RADIUS)
  const top = LINE_WIDTH / 2 // keep the thick stroke inside the canvas
  const points: Point[] = []
  for (let i = 0; i < 256; i++) {
    // Log-ish scale so mid-tones stay visible next to spikes
    const y = h - Math.sqrt(Math.min(1, smooth[i] / max)) * h
    points.push({ x: (i / 255) * w, y: Math.min(h, Math.max(top, y)) })
  }
  return points
}

/** Rounded curve through the points (quadratic segments via midpoints). */
function traceCurve(ctx: CanvasRenderingContext2D, points: Point[]): void {
  ctx.moveTo(points[0].x, points[0].y)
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
  ctx.clearRect(0, 0, cssW, cssH)

  const max = Math.max(1, data.maxCount)
  ctx.lineJoin = "round"
  ctx.lineCap = "round"

  // Luminance: filled muted-gray shape under the smoothed curve
  ctx.globalCompositeOperation = "source-over"
  const luma = curvePoints(data.luma, max, cssW, cssH)
  ctx.beginPath()
  ctx.moveTo(0, cssH)
  ctx.lineTo(luma[0].x, luma[0].y)
  traceCurve(ctx, luma)
  ctx.lineTo(cssW, cssH)
  ctx.closePath()
  ctx.fillStyle = LUMA_FILL
  ctx.fill()

  // R/G/B: rounded strokes, screen-blended so overlaps read as combined light
  ctx.globalCompositeOperation = "screen"
  ctx.lineWidth = LINE_WIDTH
  for (const { key, color } of CHANNELS) {
    ctx.beginPath()
    traceCurve(ctx, curvePoints(data[key], max, cssW, cssH))
    ctx.strokeStyle = color
    ctx.stroke()
  }
  ctx.globalCompositeOperation = "source-over"
}

function ClippingIndicator(props: { lit: boolean; side: "left" | "right"; label: string }): React.JSX.Element {
  const { lit, side, label } = props
  return (
    <Tooltip>
      <TooltipTrigger
        render={
          <span
            aria-label={label}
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
        {label}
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
    const onDprChange = (): void => draw(canvas, data)
    mq.addEventListener("change", onDprChange)
    return () => {
      observer.disconnect()
      mq.removeEventListener("change", onDprChange)
    }
  }, [data])

  const zoneFor = (e: React.PointerEvent<HTMLDivElement>) => {
    const rect = e.currentTarget.getBoundingClientRect()
    return {
      rect,
      zone: zoneAt(rect.width > 0 ? (e.clientX - rect.left) / rect.width : 0)
    }
  }

  const onPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.button !== 0 || !data) return
    const { rect, zone } = zoneFor(e)
    const { editor } = useAppStore.getState()
    if (!editor.editingImageId) return
    const startValue = editor.editSettings[zone.path as "exposure"]
    dragRef.current = { zone, startX: e.clientX, startValue, width: rect.width, moved: false }
    e.currentTarget.setPointerCapture(e.pointerId)
  }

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
    useAppStore.getState().editor.setAdjustment(drag.zone.path, next)
  }

  const onPointerUp = () => {
    const drag = dragRef.current
    dragRef.current = null
    // A click with no movement changed nothing — don't litter the history.
    if (drag?.moved) useAppStore.getState().editor.commitHistory(drag.zone.label)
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
              lit={data.clippedShadows}
              side="left"
              label={t("develop.histogram-widget.shadow-clipping")}
            />
            <ClippingIndicator
              lit={data.clippedHighlights}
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
