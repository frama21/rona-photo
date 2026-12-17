import { useMemo, useRef, useState } from "react"
import { useT } from "@/shared/i18n"
import { cn, formatSigned } from "@/shared/helpers"
import { parametricCurve, type ToneCurve } from "@/core/entities/edit-settings"
import { useEditorStore } from "../../../../stores"
import { useInteractionScrub } from "../../../../hooks"
import { labelOf } from "../../../../helpers"
import {
  GRAPH_SIZE,
  PARAMETRIC_DRAG_RANGE,
  PARAMETRIC_REGION_LABEL,
  PARAMETRIC_REGION_ORDER
} from "../../constants/tone-curve.constants"
import { curvePath, regionAt } from "../../helpers/tone-curve-editor.helpers"
import type { ParametricRegion } from "../../types"
import { CurveFrame } from "./CurveFrame"
import { SplitTrack } from "./SplitTrack"

/**
 * The parametric curve (DS GraphEditor): drag up or down inside a region of the graph to lift or lower it, move the
 * region edges on the one track below. Each region is also a slider for the keyboard; no other sliders. `onPhoto`
 * draws it over the photo (phone Curve mode), `size` px wide.
 */
export function ParametricCurve(
  props: Readonly<{ curve: ToneCurve; label: string; onPhoto?: boolean; size?: number }>
): React.JSX.Element {
  const { curve, label, onPhoto, size } = props
  const t = useT()
  const svgRef = useRef<SVGSVGElement>(null)
  const drag = useRef<{ region: ParametricRegion; startY: number; start: number; height: number } | null>(null)
  const keyStart = useRef<{ region: ParametricRegion; start: number } | null>(null)
  // The region the readout names: the one being dragged, else the focused one, else the one under the mouse.
  const scrub = useInteractionScrub()
  const [dragging, setDragging] = useState<ParametricRegion | null>(null)
  const [focused, setFocused] = useState<ParametricRegion | null>(null)
  const [hovered, setHovered] = useState<ParametricRegion | null>(null)
  const shown = dragging ?? focused ?? hovered
  const line = useMemo(() => curvePath(parametricCurve(curve)), [curve])

  /**
   * Stores a region's value, clamped to -100..100 (live, no undo step yet).
   * @param region - The region.
   * @param v - The wanted value.
   */
  const set = (region: ParametricRegion, v: number): void => {
    useEditorStore.getState().setAdjustment(`toneCurve.${region}`, Math.max(-100, Math.min(100, Math.round(v))))
  }
  /**
   * One undo step when the region changed.
   * @param region - The region.
   * @param start - Its value before the gesture.
   */
  const commit = (region: ParametricRegion, start: number): void => {
    const v = useEditorStore.getState().editSettings.toneCurve[region]
    if (v !== start)
      useEditorStore.getState().commitHistory(`Curve ${PARAMETRIC_REGION_LABEL[region]} ${formatSigned(v, 0)}`)
  }
  /**
   * The region under a pointer.
   * @param e - The pointer event.
   * @returns The region and the graph's rectangle.
   */
  const regionOf = (e: React.PointerEvent): { region: ParametricRegion; r: DOMRect } => {
    const r = svgRef.current!.getBoundingClientRect()
    return { region: regionAt(curve, (e.clientX - r.left) / r.width), r }
  }

  /**
   * Starts a vertical drag in the region under the pointer.
   * @param e - The pointer event.
   */
  const onPointerDown = (e: React.PointerEvent<SVGSVGElement>): void => {
    if (e.button !== 0) return
    const { region, r } = regionOf(e)
    drag.current = { region, startY: e.clientY, start: curve[region], height: r.height }
    setDragging(region)
    scrub(true)
    svgRef.current?.setPointerCapture(e.pointerId)
  }
  /**
   * Lifts or lowers the dragged region; with the mouse and no drag, names the region under it.
   * @param e - The pointer event.
   */
  const onPointerMove = (e: React.PointerEvent<SVGSVGElement>): void => {
    const d = drag.current
    if (d) set(d.region, d.start - ((e.clientY - d.startY) / d.height) * PARAMETRIC_DRAG_RANGE)
    else if (e.pointerType === "mouse") setHovered(regionOf(e).region)
  }
  /** Ends the drag with one undo step when the region changed. */
  const onPointerUp = (): void => {
    const d = drag.current
    drag.current = null
    setDragging(null)
    scrub(false)
    if (d) commit(d.region, d.start)
  }
  /**
   * Arrows lift (up/right) or lower (down/left) the focused region by 1, Shift 10.
   * @param e - The key event.
   * @param region - The focused region.
   */
  const onKeyDown = (e: React.KeyboardEvent, region: ParametricRegion): void => {
    const step = e.shiftKey ? 10 : 1
    let delta = 0
    if (e.key === "ArrowUp" || e.key === "ArrowRight") delta = step
    else if (e.key === "ArrowDown" || e.key === "ArrowLeft") delta = -step
    if (!delta) return
    e.preventDefault()
    keyStart.current ??= { region, start: curve[region] }
    set(region, curve[region] + delta)
  }
  /** Takes the undo step once the key is released (a held key repeats). */
  const onKeyUp = (): void => {
    const k = keyStart.current
    keyStart.current = null
    if (k) commit(k.region, k.start)
  }

  const edges = [0, curve.shadowSplit, curve.midtoneSplit, curve.highlightSplit, 100]
  const activeFill = onPhoto ? "fill-white/10" : "fill-foreground/5"
  // The three region edges, each keyed by the region it closes.
  const dividers = PARAMETRIC_REGION_ORDER.slice(0, 3).map((region, i) => ({ region, at: edges[i + 1] }))

  return (
    <div className="grid justify-items-center gap-2">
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
        onPointerLeave={() => setHovered(null)}
        className="cursor-ns-resize"
      >
        {PARAMETRIC_REGION_ORDER.map((region, i) => (
          <rect
            key={region}
            role="slider"
            tabIndex={0}
            aria-label={labelOf(t, PARAMETRIC_REGION_LABEL[region])}
            aria-orientation="vertical"
            aria-valuemin={-100}
            aria-valuemax={100}
            aria-valuenow={curve[region]}
            aria-valuetext={formatSigned(curve[region], 0)}
            x={(edges[i] / 100) * GRAPH_SIZE}
            width={((edges[i + 1] - edges[i]) / 100) * GRAPH_SIZE}
            y={0}
            height={GRAPH_SIZE}
            onKeyDown={e => onKeyDown(e, region)}
            onKeyUp={onKeyUp}
            onFocus={() => setFocused(region)}
            onBlur={() => setFocused(null)}
            className={cn(
              "outline-none focus-visible:stroke-focus-outer",
              shown === region ? activeFill : "fill-transparent"
            )}
            strokeWidth={2}
            vectorEffect="non-scaling-stroke"
          />
        ))}
        {dividers.map(d => (
          <line
            key={d.region}
            x1={(d.at / 100) * GRAPH_SIZE}
            x2={(d.at / 100) * GRAPH_SIZE}
            y1={0}
            y2={GRAPH_SIZE}
            className={cn("pointer-events-none", onPhoto ? "stroke-white/60" : "stroke-border-strong")}
            strokeWidth={1}
            vectorEffect="non-scaling-stroke"
          />
        ))}
        <path
          d={line}
          className={cn("pointer-events-none fill-none", onPhoto ? "stroke-white" : "stroke-foreground")}
          strokeWidth={2}
          vectorEffect="non-scaling-stroke"
        />
      </CurveFrame>
      <SplitTrack curve={curve} onPhoto={onPhoto} size={size} />
      <p
        className={cn(
          "text-center text-xs tabular-nums",
          onPhoto ? "text-white drop-shadow-[0_0_1px_var(--scrim)]" : "text-muted-foreground"
        )}
      >
        {shown
          ? t("develop.curve.region-value", {
              region: labelOf(t, PARAMETRIC_REGION_LABEL[shown]),
              value: formatSigned(curve[shown], 0)
            })
          : t("develop.curve.hint-parametric")}
      </p>
    </div>
  )
}
