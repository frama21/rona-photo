import { labelOf } from "../../../helpers/labels.helpers"
import { useEffect, useId, useMemo, useRef, useState } from "react"
import { Triangle } from "lucide-react"
import { useHistogram } from "../../../hooks/useHistogram"
import { summarizeHistogram } from "@/core/render/helpers/histogram.helpers"
import type { ChannelFlags } from "@/core/render/types/histogram.types"
import { describeHistogram } from "../helpers/describe-histogram.helpers"
import { Skeleton, Tooltip, TooltipContent, TooltipTrigger } from "@/shared/components/ui"
import { cn } from "@/shared/helpers/cn.helpers"
import { ExifReadout } from "./ExifReadout"
import { HistogramZones } from "./HistogramZones"
import { useT } from "@/shared/i18n"
import { useEditorStore } from "../../../stores/editor.store"
import {
  draw,
  clippedChannelNames,
  zoneAt
} from "@/features/develop/components/histogram/helpers/histogram-widget.helpers"
import { DRAG_ZONES } from "@/features/develop/components/histogram/constants/histogram-widget.constants"
import type { HistogramDrag } from "@/features/develop/components/histogram/types/histogram-widget.types"

function ClippingIndicator(
  props: Readonly<{
    channels: ChannelFlags
    side: "left" | "right"
    label: string
  }>
): React.JSX.Element {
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

export function HistogramWidget(
  props: Readonly<{
    className?: string
    /** Mobile mini-histogram: shorter, and no desktop-only hover zone overlay. */
    compact?: boolean
    /** Top of the right panel: panel-wide with no padding or corners, 128 px tall (design-system Histogram `bleed`). */
    bleed?: boolean
  }>
): React.JSX.Element {
  const t = useT()

  const { className, compact, bleed } = props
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
    <div className={cn("flex flex-col", className)}>
      <fieldset
        className={cn(
          "min-w-0 relative w-full shrink-0 overflow-hidden bg-canvas",
          bleed ? "h-32" : "rounded-md",
          !bleed && (compact ? "h-12" : "h-20")
        )}
        aria-label={t("develop.histogram-widget.histogram")}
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
            {/* Desktop hover: reveal the five tonal drag zones (Blacks, Shadows ·
                Exposure, Highlights, Whites) so it's clear which part of the
                curve each drag moves. Hidden on the compact mobile histogram. */}
            {!compact && hoverZone && (
              <div aria-hidden className="pointer-events-none absolute inset-0 flex">
                {/* Equal fifths, as `zoneAt` hit-tests them. Only the hovered zone is named: five names do not fit a
                    280 px panel, and a long one widened its zone and pushed Whites out of the box. The end zones pin
                    their name to the box's edge so it is never clipped. */}
                {DRAG_ZONES.map((z, i) => (
                  <div
                    key={z.path}
                    className={cn(
                      "relative flex min-w-0 flex-1 basis-0 items-end",
                      i === 0 ? "justify-start" : i === DRAG_ZONES.length - 1 ? "justify-end" : "justify-center",
                      i > 0 && "border-l border-foreground/15",
                      z.label === hoverZone && "bg-foreground/10"
                    )}
                  >
                    {z.label === hoverZone && (
                      <span className="mx-1 mb-1 whitespace-nowrap rounded-sm bg-toolbar/90 px-1 text-xs font-medium leading-none text-foreground">
                        {labelOf(t, z.label)}
                      </span>
                    )}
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
          <div className="relative flex h-full w-full items-center justify-center">
            {/* Shimmers while the first histogram is computed (a photo opening); the note says what it is if none comes. */}
            <Skeleton aria-hidden="true" className="absolute inset-0 rounded-none opacity-60" />
            <span className="relative text-xs text-muted-foreground">
              {t("develop.histogram-widget.no-histogram-data")}
            </span>
          </div>
        )}
      </fieldset>
      <ExifReadout className={cn("shrink-0", bleed ? "px-4 py-2" : "pt-2")} />
    </div>
  )
}
