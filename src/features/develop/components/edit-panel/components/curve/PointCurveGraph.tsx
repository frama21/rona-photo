import { useMemo, useRef, useState } from "react"
import { cn } from "@/shared/helpers"
import { useT } from "@/shared/i18n"
import {
  CURVE_CHANNELS,
  isStraightCurve,
  pointCurve,
  type CurveChannel,
  type CurvePoint,
  type ToneCurve
} from "@/core/entities/edit-settings"
import { useEditorStore } from "../../../../stores"
import { useInteractionScrub } from "../../../../hooks"
import {
  CURVE_LINE_CLASS,
  CURVE_MODE_HISTORY,
  DOUBLE_PRESS_MS,
  GRAPH_SIZE,
  POINT_HIT_PX,
  POINT_STEP,
  POINT_STEP_LARGE
} from "../../constants/tone-curve.constants"
import { addPoint, curvePath, movePoint, removePoint, toLevel } from "../../helpers/tone-curve-editor.helpers"
import { CurveFrame } from "./CurveFrame"

/**
 * One point curve: press the graph to add a point and drag it, drag a point to move it, press a point twice (or
 * Delete) to remove it, arrows to nudge. Every gesture or key press is one undo step. `onPhoto` draws it over the
 * photo (phone Curve mode), `size` px wide.
 */
export function PointCurveGraph(
  props: Readonly<{ channel: CurveChannel; curve: ToneCurve; label: string; onPhoto?: boolean; size?: number }>
): React.JSX.Element {
  const { channel, curve, label, onPhoto, size } = props
  /**
   * A channel's line colour; RGB is white over the photo.
   * @param ch - The channel.
   * @returns Its stroke class.
   */
  const lineClass = (ch: CurveChannel): string => (onPhoto && ch === "rgb" ? "stroke-white" : CURVE_LINE_CLASS[ch])
  // Graph units per CSS px: points keep their on-screen size however large the graph over the photo is.
  const unit = onPhoto && size ? GRAPH_SIZE / size : 1
  const t = useT()
  const svgRef = useRef<SVGSVGElement>(null)
  const points = curve[channel]
  const [selected, setSelected] = useState<number | null>(null)
  const drag = useRef<{ index: number; moved: boolean } | null>(null)
  const scrub = useInteractionScrub()
  const lastPress = useRef<{ index: number; at: number } | null>(null)
  const keyMoved = useRef(false)
  const path = `toneCurve.${channel}`

  const line = useMemo(() => curvePath(pointCurve(points)), [points])
  const ghosts = useMemo(
    () =>
      CURVE_CHANNELS.filter(ch => ch !== channel && !isStraightCurve(curve[ch])).map(ch => ({
        ch,
        d: curvePath(pointCurve(curve[ch]))
      })),
    [curve, channel]
  )

  /**
   * Stores the channel's new points (live, no undo step yet).
   * @param next - The new point list.
   */
  const set = (next: CurvePoint[]): void => {
    useEditorStore.getState().setAdjustment(path, next)
  }
  /** Takes one undo step for this channel. */
  const commit = (): void => {
    useEditorStore.getState().commitHistory(`Curve ${CURVE_MODE_HISTORY[channel]}`)
  }

  /**
   * Graph coordinates (0..1, y up) of a pointer event, plus the graph's size on screen.
   * @param e - The pointer event.
   * @returns x, y and the rendered width in CSS px.
   */
  const at = (e: React.PointerEvent): { x: number; y: number; px: number } => {
    const r = svgRef.current!.getBoundingClientRect()
    return { x: (e.clientX - r.left) / r.width, y: 1 - (e.clientY - r.top) / r.height, px: r.width }
  }

  /**
   * Grabs the nearest point, removes it on a second press, or adds one under the pointer.
   * @param e - The pointer event.
   */
  const onPointerDown = (e: React.PointerEvent<SVGSVGElement>): void => {
    if (e.button !== 0) return
    const { x, y, px } = at(e)
    // The nearest point within the touch target is grabbed; otherwise a new point is added under the pointer.
    let index = -1
    let best = POINT_HIT_PX
    points.forEach(([pxv, pyv], i) => {
      const d = Math.hypot((pxv - x) * px, (pyv - y) * px)
      if (d <= best) {
        best = d
        index = i
      }
    })
    const now = e.timeStamp
    if (index >= 0 && lastPress.current?.index === index && now - lastPress.current.at < DOUBLE_PRESS_MS) {
      lastPress.current = null
      const next = removePoint(points, index)
      if (next) {
        set(next)
        commit()
        setSelected(null)
      }
      return
    }
    if (index < 0) {
      const added = addPoint(points, x, y)
      if (!added) return
      set(added.points)
      index = added.index
      drag.current = { index, moved: true }
    } else drag.current = { index, moved: false }
    lastPress.current = { index, at: now }
    setSelected(index)
    scrub(true)
    svgRef.current?.setPointerCapture(e.pointerId)
    // Keyboard users then continue from the same point.
    ;(svgRef.current?.querySelector(`[data-index="${index}"]`) as SVGElement | null)?.focus({
      preventScroll: true
    })
  }

  /**
   * Drags the grabbed point.
   * @param e - The pointer event.
   */
  const onPointerMove = (e: React.PointerEvent<SVGSVGElement>): void => {
    const d = drag.current
    if (!d) return
    const { x, y } = at(e)
    set(movePoint(useEditorStore.getState().editSettings.toneCurve[channel], d.index, x, y))
    d.moved = true
  }

  /** Ends the gesture with one undo step when something moved. */
  const onPointerUp = (): void => {
    if (drag.current?.moved) commit()
    drag.current = null
    scrub(false)
  }

  /**
   * Arrows nudge the focused point, Delete/Backspace removes a middle point.
   * @param e - The key event.
   * @param index - The focused point.
   */
  const onKeyDown = (e: React.KeyboardEvent, index: number): void => {
    const step = e.shiftKey ? POINT_STEP_LARGE : POINT_STEP
    const [x, y] = points[index]
    let next: CurvePoint[] | null = null
    if (e.key === "ArrowLeft") next = movePoint(points, index, x - step, y)
    else if (e.key === "ArrowRight") next = movePoint(points, index, x + step, y)
    else if (e.key === "ArrowUp") next = movePoint(points, index, x, y + step)
    else if (e.key === "ArrowDown") next = movePoint(points, index, x, y - step)
    else if (e.key === "Delete" || e.key === "Backspace") {
      next = removePoint(points, index)
      if (next) setSelected(null)
    }
    if (!next) return
    e.preventDefault()
    set(next)
    keyMoved.current = true
  }

  // A held arrow repeats keydown; the undo step is taken once, when the key is released.
  /** Takes the undo step for a key press once the key is released. */
  const onKeyUp = (): void => {
    if (keyMoved.current) commit()
    keyMoved.current = false
  }

  const shown = selected !== null && selected < points.length ? points[selected] : null

  return (
    <div className="grid gap-2">
      <CurveFrame
        ref={svgRef}
        onPhoto={onPhoto}
        size={size}
        role="group"
        aria-label={t("develop.curve.graph", { mode: label })}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={onPointerUp}
        onLostPointerCapture={() => scrub(false)}
        className="cursor-crosshair"
      >
        {ghosts.map(g => (
          <path
            key={g.ch}
            d={g.d}
            className={cn("fill-none opacity-50", lineClass(g.ch))}
            strokeWidth={1}
            vectorEffect="non-scaling-stroke"
          />
        ))}
        <path
          d={line}
          className={cn("fill-none", lineClass(channel))}
          strokeWidth={2}
          vectorEffect="non-scaling-stroke"
        />
        {points.map(([x, y], i) => (
          <g
            key={i} // NOSONAR: points have no id; the index is the identity (data-index, drag, focus) and is stable within one gesture
            data-index={i}
            role="slider"
            tabIndex={0}
            aria-label={t("develop.curve.point", { n: i + 1, count: points.length })}
            aria-valuemin={0}
            aria-valuemax={255}
            aria-valuenow={toLevel(y)}
            aria-valuetext={t("develop.curve.point-value", { input: toLevel(x), output: toLevel(y) })}
            onKeyDown={e => onKeyDown(e, i)}
            onKeyUp={onKeyUp}
            onFocus={() => setSelected(i)}
            className="group cursor-grab outline-none"
            transform={`translate(${x * GRAPH_SIZE} ${(1 - y) * GRAPH_SIZE})`}
          >
            <circle r={POINT_HIT_PX * unit} className="fill-transparent" />
            <circle
              r={(selected === i ? 10 : 9) * unit}
              className={cn(
                onPhoto ? "fill-white" : "fill-foreground",
                "stroke-background group-focus-visible:stroke-focus-outer",
                selected === i && "stroke-accent-strong"
              )}
              strokeWidth={(selected === i ? 2.5 : 2) * unit}
            />
          </g>
        ))}
      </CurveFrame>
      <p
        className={cn(
          "text-center text-xs tabular-nums",
          onPhoto ? "text-white drop-shadow-[0_0_1px_var(--scrim)]" : "text-muted-foreground"
        )}
      >
        {shown
          ? t("develop.curve.readout", { input: toLevel(shown[0]), output: toLevel(shown[1]) })
          : t("develop.curve.hint")}
      </p>
    </div>
  )
}
