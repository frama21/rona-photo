/**
 * Guided Upright overlay (PRD §4.4.4): draw 2–4 lines along features that
 * should be vertical or horizontal, then Apply to solve the perspective
 * keystone. Each drawn segment is auto-tagged vertical/horizontal by its screen
 * angle; click a line to flip its axis. The pipeline renders the UNCROPPED
 * image while this tool is active, so segment coordinates (normalized to the
 * displayed image) are source coordinates.
 */

import { useEffect, useRef, useReducer } from "react"
import { solveGuidedUpright } from "../../../helpers/guided-upright.helpers"
import { type GuideLine } from "../../../types/guided-upright.types"
import { Button, toast } from "@/shared/components/ui"
import { cn } from "@/shared/helpers/cn.helpers"
import { useT } from "@/shared/i18n"
import { useEditorStore } from "../../../stores/editor.store"
import { useGuideUprightStore } from "../../../stores/guide-upright.store"
import type { Segment } from "../../../types/guide-upright.types"
import type { GuideUprightOverlayProps } from "@/features/develop/components/viewer/types/guide-upright-overlay.types"
import { MAX_LINES, MIN_LEN } from "@/features/develop/components/viewer/constants/guide-upright-overlay.constants"
import { axisOf } from "@/features/develop/components/viewer/helpers/guide-upright-overlay.helpers"

export function GuideUprightOverlay({ dispW, dispH }: Readonly<GuideUprightOverlayProps>) {
  const segments = useGuideUprightStore(s => s.segments)
  const { setSegments } = useGuideUprightStore.getState()
  const rootRef = useRef<SVGSVGElement>(null)
  const draftRef = useRef<Segment | null>(null)
  const [, force] = useReducer((n: number) => n + 1, 0)

  // Clear drawn guides on unmount so switching tools never leaves stale lines behind.
  useEffect(() => () => useGuideUprightStore.getState().setSegments([]), [])

  /**
   * The pointer in normalised overlay coordinates.
   * @param e - The pointer event.
   * @returns The normalised point.
   */
  const toNorm = (e: React.PointerEvent): { x: number; y: number } => {
    const r = rootRef.current?.getBoundingClientRect()
    if (!r || r.width === 0 || r.height === 0) return { x: 0, y: 0 }
    return {
      x: Math.min(1, Math.max(0, (e.clientX - r.left) / r.width)),
      y: Math.min(1, Math.max(0, (e.clientY - r.top) / r.height))
    }
  }

  /**
   * Starts drawing a guide, or toggles the axis of the guide under the pointer.
   * @param e - The pointer event.
   */
  const onPointerDown = (e: React.PointerEvent) => {
    if (e.button !== 0) return
    // Clicking an existing line toggles its axis rather than starting a new one.
    const target = e.target as Element
    const idx = (target as HTMLElement | SVGElement).dataset.line ?? null
    if (idx !== null) {
      const i = Number(idx)
      setSegments(
        segments.map((s, k) => (k === i ? { ...s, axis: s.axis === "vertical" ? "horizontal" : "vertical" } : s))
      )
      return
    }
    if (segments.length >= MAX_LINES) return
    const p = toNorm(e)
    draftRef.current = { x1: p.x, y1: p.y, x2: p.x, y2: p.y, axis: "vertical" }
    rootRef.current?.setPointerCapture(e.pointerId)
    force()
  }

  /**
   * Extends the guide being drawn.
   * @param e - The pointer event.
   */
  const onPointerMove = (e: React.PointerEvent) => {
    if (!draftRef.current) return
    const p = toNorm(e)
    const d = draftRef.current
    d.x2 = p.x
    d.y2 = p.y
    d.axis = axisOf(p.x - d.x1, p.y - d.y1)
    force()
  }

  /** Finishes the guide (too-short lines are dropped); at most four are kept. */
  const onPointerUp = () => {
    const d = draftRef.current
    draftRef.current = null
    if (!d) return
    const len = Math.hypot(d.x2 - d.x1, d.y2 - d.y1)
    if (len >= MIN_LEN) setSegments([...segments, d])
    force()
  }

  const draft = draftRef.current
  const all = draft ? [...segments, draft] : segments

  return (
    <svg // NOSONAR: pointer-driven drawing surface; an <img> cannot host these handlers
      ref={rootRef}
      role="presentation"
      width={dispW}
      height={dispH}
      className="absolute inset-0 z-(--z-sticky) cursor-crosshair touch-none"
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
      onPointerCancel={onPointerUp}
    >
      {all.map((s, i) => (
        <g key={`${s.x1},${s.y1},${s.x2},${s.y2}`}>
          {/* Fat invisible hit line for easy axis-toggle clicks. */}
          <line
            data-line={i < segments.length ? i : undefined}
            x1={s.x1 * dispW}
            y1={s.y1 * dispH}
            x2={s.x2 * dispW}
            y2={s.y2 * dispH}
            stroke="transparent"
            strokeWidth={16}
          />
          <line
            x1={s.x1 * dispW}
            y1={s.y1 * dispH}
            x2={s.x2 * dispW}
            y2={s.y2 * dispH}
            className={cn(s.axis === "vertical" ? "text-selection" : "text-status-warning", "pointer-events-none")}
            stroke="currentColor"
            strokeWidth={2}
            vectorEffect="non-scaling-stroke"
          />
        </g>
      ))}
    </svg>
  )
}

/** Floating toolbar for the Guided Upright tool (mirrors CropToolbar). */
export function GuideUprightToolbar() {
  const t = useT()

  const segments = useGuideUprightStore(s => s.segments)
  const { setSegments } = useGuideUprightStore.getState()

  const vCount = segments.filter(s => s.axis === "vertical").length
  const hCount = segments.filter(s => s.axis === "horizontal").length
  const canApply = vCount >= 2 || hCount >= 2

  /** Solves the keystone from the guides and applies it (one undo step). */
  const apply = () => {
    const guides: GuideLine[] = segments.map(s => ({ ...s }))
    const { vertical, horizontal, clamped } = solveGuidedUpright(guides)
    const editor = useEditorStore.getState()
    editor.setAdjustment("geometry.vertical", vertical)
    editor.setAdjustment("geometry.horizontal", horizontal)
    editor.setAdjustment("geometry.upright", "guided")
    editor.commitHistory("Guided Upright")
    setSegments([])
    editor.setActiveTool("none")
    toast(
      clamped
        ? {
            type: "warning",
            title: t("develop.guide-upright.clamped"),
            description: t("develop.guide-upright.clamped-hint")
          }
        : { type: "info", title: t("develop.guide-upright.applied") }
    )
  }

  /** Leaves the guided upright tool. */
  const done = () => {
    useEditorStore.getState().setActiveTool("none")
  }

  return (
    // Mobile: just above the bottom bar (toasts use the top), text over the buttons; desktop: one row, bottom centre.
    <div className="animate-rise absolute bottom-[calc(5.5rem+env(safe-area-inset-bottom))] left-1/2 z-(--z-sheet) flex w-max max-w-[calc(100%-1.5rem)] -translate-x-1/2 flex-col items-center gap-1.5 rounded-lg border border-panel-border bg-toolbar px-3 py-2 md:bottom-3 md:flex-row md:gap-2 md:py-1.5">
      <span className="text-center text-xs text-muted-foreground">
        {segments.length === 0
          ? t("develop.guide-upright.draw")
          : t("develop.guide-upright.counts", { vertical: vCount, horizontal: hCount })}
      </span>
      <div className="flex items-center gap-2">
        <Button
          variant="text"
          size="small"
          className="h-7 px-2 text-xs"
          disabled={segments.length === 0}
          onClick={() => setSegments([])}
        >
          {t("common.reset")}
        </Button>
        <Button
          variant="flat"
          color="accent"
          size="small"
          className="h-7 px-2 text-xs"
          disabled={!canApply}
          onClick={apply}
        >
          {t("develop.guide-upright-overlay.apply")}
        </Button>
        <Button variant="tonal" size="small" className="h-7 px-2 text-xs" onClick={done}>
          {t("common.done")}
        </Button>
      </div>
    </div>
  )
}
