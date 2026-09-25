/**
 * Guided Upright overlay (PRD §4.4.4): draw 2–4 lines along features that
 * should be vertical or horizontal, then Apply to solve the perspective
 * keystone. Each drawn segment is auto-tagged vertical/horizontal by its screen
 * angle; click a line to flip its axis. The pipeline renders the UNCROPPED
 * image while this tool is active, so segment coordinates (normalized to the
 * displayed image) are source coordinates.
 */
import { useEffect, useRef, useState } from "react"
import { solveGuidedUpright, type GuideLine } from "../../../crop"
import { Button, toast } from "@/shared/components/ui"
import { cn } from "@/shared/helpers/cn.helper"
import { useT } from "@/shared/i18n"
import { useEditorStore } from "../../../stores/editor.store"

interface Segment {
  x1: number
  y1: number
  x2: number
  y2: number
  axis: "vertical" | "horizontal"
}

interface GuideUprightOverlayProps {
  dispW: number
  dispH: number
}

const MAX_LINES = 4
const MIN_LEN = 0.03 // ignore accidental taps

/**
 * Classify a segment as vertical or horizontal by its screen angle (~45° split).
 * @param dx - Horizontal extent.
 * @param dy - Vertical extent.
 * @returns The axis.
 */
function axisOf(dx: number, dy: number): "vertical" | "horizontal" {
  return Math.abs(dy) >= Math.abs(dx) ? "vertical" : "horizontal"
}

/** Shared state between the overlay and its toolbar (module-scoped, one editor). */
const listeners = new Set<() => void>()
let segments: Segment[] = []
/**
 * Replaces the drawn guides and notifies subscribers.
 * @param next - The guides.
 */
function setSegments(next: Segment[]): void {
  segments = next
  for (const l of listeners) l()
}

export function GuideUprightOverlay({ dispW, dispH }: GuideUprightOverlayProps) {
  const rootRef = useRef<SVGSVGElement>(null)
  const draftRef = useRef<Segment | null>(null)
  const [, force] = useState(0)

  // Subscribe to the shared segment store; clear drawn guides on unmount so
  // switching tools never leaves stale lines behind.
  useEffect(() => {
    /**
     * Re-renders when the guides change.
     * @returns Nothing.
     */
    const cb = () => force(n => n + 1)
    listeners.add(cb)
    return () => {
      listeners.delete(cb)
      setSegments([])
    }
  }, [])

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
    const idx = target.getAttribute("data-line")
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
    force(n => n + 1)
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
    force(n => n + 1)
  }

  /** Finishes the guide (too-short lines are dropped); at most four are kept. */
  const onPointerUp = () => {
    const d = draftRef.current
    draftRef.current = null
    if (!d) return
    const len = Math.hypot(d.x2 - d.x1, d.y2 - d.y1)
    if (len >= MIN_LEN) setSegments([...segments, d])
    force(n => n + 1)
  }

  const draft = draftRef.current
  const all = draft ? [...segments, draft] : segments

  return (
    <svg
      ref={rootRef}
      role="presentation"
      width={dispW}
      height={dispH}
      className="absolute inset-0 z-10 cursor-crosshair touch-none"
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
      onPointerCancel={onPointerUp}
    >
      {all.map((s, i) => (
        <g key={i}>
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

  const [, force] = useState(0)
  useEffect(() => {
    /**
     * Re-renders when the guides change.
     * @returns Nothing.
     */
    const cb = () => force(n => n + 1)
    listeners.add(cb)
    return () => {
      listeners.delete(cb)
    }
  }, [])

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
    <div className="animate-rise absolute bottom-[calc(5.5rem+env(safe-area-inset-bottom))] left-1/2 z-30 flex w-max max-w-[calc(100%-1.5rem)] -translate-x-1/2 flex-col items-center gap-1.5 rounded-lg border border-panel-border bg-toolbar/90 px-3 py-2 backdrop-blur md:bottom-3 md:flex-row md:gap-2 md:py-1.5">
      <span className="text-center text-xs text-muted-foreground">
        {segments.length === 0
          ? t("develop.guide-upright.draw")
          : t("develop.guide-upright.counts", { vertical: vCount, horizontal: hCount })}
      </span>
      <div className="flex items-center gap-2">
        <Button
          variant="ghost"
          size="sm"
          className="h-7 px-2 text-xs"
          disabled={segments.length === 0}
          onClick={() => setSegments([])}
        >
          {t("common.reset")}
        </Button>
        <Button size="sm" className="h-7 px-2 text-xs" disabled={!canApply} onClick={apply}>
          {t("develop.guide-upright-overlay.apply")}
        </Button>
        <Button variant="secondary" size="sm" className="h-7 px-2 text-xs" onClick={done}>
          {t("common.done")}
        </Button>
      </div>
    </div>
  )
}
