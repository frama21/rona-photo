/**
 * Interactive gizmos for brush / linear / radial masks (PRD L3.5, UID §7.3).
 * Coordinates are stored in FULL-image normalized space; the parent supplies
 * converters that account for zoom, pan and an applied crop.
 * Pointer handling lives here; hit tests / pointer → parameter math in `lib/mask-geometry`, drawing in the gizmo components.
 */

import { useId, useRef, useState } from "react"
import type { BrushStroke } from "@/shared/entities/masks"
import { formatSigned } from "@/shared/helpers"
import { hitLinear, hitRadial, radialAngleFromPointer, radialRadiiFromPointer } from "../helpers"
import type { Point } from "@/features/develop/components/viewer/types/mask-geometry.types"
import { BrushLayer } from "./BrushLayer"
import { LinearGizmo } from "./LinearGizmo"
import { RadialGizmo } from "./RadialGizmo"
import { MaskKeyHandles } from "./MaskKeyHandles"
import { useLocale } from "@/shared/i18n"
import { useEditorStore } from "../../../stores"
import { useInteractionScrub } from "../../../hooks"
import type { MaskGizmosProps, Drag } from "@/features/develop/components/viewer/types/mask-gizmos.types"
import { ensureMask } from "@/features/develop/components/viewer/helpers"

export function MaskGizmos({ dispW, dispH, fullDispW, fullDispH, toImage, toDisplay }: Readonly<MaskGizmosProps>) {
  const locale = useLocale()
  const activeTool = useEditorStore(s => s.activeTool)
  const activeMaskId = useEditorStore(s => s.activeMaskId)
  const masks = useEditorStore(s => s.masks)
  const brushSettings = useEditorStore(s => s.brushSettings)

  const featherFilterId = useId()
  const rootRef = useRef<SVGSVGElement>(null)
  const dragRef = useRef<Drag | null>(null)
  const scrub = useInteractionScrub()
  const lastScreenRef = useRef<Point | null>(null)
  const [livePoints, setLivePoints] = useState<Point[] | null>(null)
  const [cursor, setCursor] = useState<Point | null>(null)
  const [angleBadge, setAngleBadge] = useState<{ x: number; y: number; angle: number } | null>(null)

  const interactive = activeTool === "brush" || activeTool === "linear" || activeTool === "radial"
  const activeMask = masks.find(m => m.id === activeMaskId) ?? null

  /**
   * The pointer in overlay pixels.
   * @param e - The pointer event.
   * @returns The local point.
   */
  const localPoint = (e: React.PointerEvent): Point => {
    const r = rootRef.current?.getBoundingClientRect()
    if (!r) return { x: 0, y: 0 }
    return { x: e.clientX - r.left, y: e.clientY - r.top }
  }

  /**
   * Grabs a linear-gradient handle, or starts a new gradient when none is hit.
   * @param pt - The pointer in normalised image space.
   * @param local - The pointer in overlay pixels.
   * @returns False when no mask could be grabbed or created.
   */
  const startLinear = (pt: Point, local: Point): boolean => {
    const mask = activeMask?.kind === "linear" ? activeMask : null
    const target = hitLinear(local, mask, toDisplay)
    let maskId = mask?.id ?? null
    if (target === "new") {
      maskId = ensureMask("linear")
      if (!maskId) return false
      useEditorStore.getState().updateMask(maskId, { x0: pt.x, y0: pt.y, x1: pt.x, y1: pt.y })
    }
    if (!maskId) return false
    dragRef.current = { kind: "linear", target, maskId, moved: target === "new" }
    return true
  }

  /**
   * Grabs a radial-gradient handle, or starts a new gradient when none is hit.
   * @param pt - The pointer in normalised image space.
   * @param local - The pointer in overlay pixels.
   * @returns False when no mask could be grabbed or created.
   */
  const startRadial = (pt: Point, local: Point): boolean => {
    const mask = activeMask?.kind === "radial" ? activeMask : null
    const target = hitRadial(local, mask, toDisplay, fullDispW, fullDispH)
    let maskId = mask?.id ?? null
    if (target === "new") {
      maskId = ensureMask("radial")
      if (!maskId) return false
      useEditorStore.getState().updateMask(maskId, { cx: pt.x, cy: pt.y, rx: 0.01, ry: 0.01 })
    }
    if (!maskId) return false
    dragRef.current = { kind: "radial", target, maskId, moved: target === "new" }
    return true
  }

  /**
   * Starts a brush stroke, or grabs or creates a gradient handle.
   * @param e - The pointer event.
   */
  const onPointerDown = (e: React.PointerEvent) => {
    if (!interactive || e.button !== 0) return
    e.preventDefault()
    const pt = toImage(e.clientX, e.clientY)
    const local = localPoint(e)

    if (activeTool === "brush") {
      if (!ensureMask("brush")) return
      dragRef.current = { kind: "brush" }
      lastScreenRef.current = local
      setLivePoints([pt])
    } else if (activeTool === "linear") {
      if (!startLinear(pt, local)) return
    } else if (activeTool === "radial") {
      if (!startRadial(pt, local)) return
    }
    // A brush stroke changes nothing on screen until it lands; gradient handles change the frame while they move.
    if (dragRef.current && dragRef.current.kind !== "brush") scrub(true)
    try {
      rootRef.current?.setPointerCapture(e.pointerId)
    } catch {
      /* capture unavailable (synthetic/stale pointer) — drag still tracks via bubbling */
    }
  }

  /**
   * Moves, rotates or resizes the grabbed radial gradient.
   * @param drag - The radial drag in progress.
   * @param pt - The pointer in normalised image space.
   * @param local - The pointer in overlay pixels.
   */
  const moveRadial = (drag: Extract<Drag, { kind: "radial" }>, pt: Point, local: Point) => {
    const editor = useEditorStore.getState()
    const mask = editor.masks.find(m => m.id === drag.maskId)
    if (mask?.kind !== "radial") return
    drag.moved = true
    const c = toDisplay({ x: mask.cx, y: mask.cy })
    if (drag.target === "move") {
      editor.updateMask(drag.maskId, { cx: pt.x, cy: pt.y })
    } else if (drag.target === "rotate") {
      const angle = radialAngleFromPointer(local, c)
      editor.updateMask(drag.maskId, { angle })
      setAngleBadge({ x: local.x, y: local.y, angle })
    } else {
      // rx / ry / a brand-new mask (angle is 0 there) all resolve from the same un-rotated delta.
      const radii = radialRadiiFromPointer(local, c, mask.angle, fullDispW, fullDispH)
      if (drag.target === "rx") editor.updateMask(drag.maskId, { rx: radii.rx })
      else if (drag.target === "ry") editor.updateMask(drag.maskId, { ry: radii.ry })
      else editor.updateMask(drag.maskId, radii)
    }
  }

  /**
   * Paints, or moves the grabbed gradient handle.
   * @param e - The pointer event.
   */
  const onPointerMove = (e: React.PointerEvent) => {
    const local = localPoint(e)
    setCursor(local)
    const drag = dragRef.current
    if (!drag) return
    const pt = toImage(e.clientX, e.clientY)
    const editor = useEditorStore.getState()

    if (drag.kind === "brush") {
      const last = lastScreenRef.current
      if (!last || Math.hypot(local.x - last.x, local.y - last.y) >= 4) {
        lastScreenRef.current = local
        setLivePoints(pts => (pts ? [...pts, pt] : [pt]))
      }
    } else if (drag.kind === "linear") {
      drag.moved = true
      if (drag.target === "p0") editor.updateMask(drag.maskId, { x0: pt.x, y0: pt.y })
      else editor.updateMask(drag.maskId, { x1: pt.x, y1: pt.y })
    } else {
      moveRadial(drag, pt, local)
    }
  }

  /** Ends the stroke or drag and records it as one undo step. */
  const onPointerUp = () => {
    const drag = dragRef.current
    dragRef.current = null
    scrub(false)
    setAngleBadge(null)
    if (!drag) return
    const editor = useEditorStore.getState()

    if (drag.kind === "brush") {
      const points = livePoints
      setLivePoints(null)
      lastScreenRef.current = null
      const maskId = editor.activeMaskId
      const mask = editor.masks.find(m => m.id === maskId)
      if (!points || points.length === 0 || mask?.kind !== "brush" || !maskId) return
      const stroke: BrushStroke = {
        points,
        size: fullDispW > 0 ? brushSettings.size / fullDispW : 0.05,
        feather: brushSettings.feather,
        flow: brushSettings.flow,
        erase: brushSettings.erase
      }
      editor.updateMask(maskId, { strokes: [...mask.strokes, stroke] })
      editor.commitHistory("Brush stroke")
    } else if (drag.moved) {
      editor.commitHistory(drag.kind === "linear" ? "Linear gradient" : "Radial gradient")
    }
  }

  let svgCursor = "pointer-events-none"
  if (interactive) svgCursor = activeTool === "brush" ? "cursor-none" : "cursor-crosshair"
  const rotating = dragRef.current?.kind === "radial" && dragRef.current.target === "rotate"

  return (
    <>
      <svg // NOSONAR: pointer-driven drawing surface; an <img> cannot host these handlers
        ref={rootRef}
        role="presentation"
        width={dispW}
        height={dispH}
        className={`absolute inset-0 z-(--z-sticky) overflow-visible touch-none text-white [filter:drop-shadow(0_0_1px_rgb(0_0_0/0.8))] ${svgCursor}`}
        style={{ pointerEvents: interactive ? "auto" : "none" }}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={onPointerUp}
        onLostPointerCapture={() => scrub(false)}
        onPointerLeave={() => setCursor(null)}
      >
        {activeMask?.kind === "linear" && <LinearGizmo mask={activeMask} toDisplay={toDisplay} />}
        {activeMask?.kind === "radial" && (
          <RadialGizmo
            mask={activeMask}
            toDisplay={toDisplay}
            fullDispW={fullDispW}
            fullDispH={fullDispH}
            rotating={rotating}
          />
        )}
        {activeTool === "brush" && (
          <BrushLayer
            brush={brushSettings}
            livePoints={livePoints}
            cursor={cursor}
            dispW={dispW}
            dispH={dispH}
            toDisplay={toDisplay}
            filterId={featherFilterId}
          />
        )}
      </svg>
      {activeMask && (activeMask.kind === "linear" || activeMask.kind === "radial") && (
        <MaskKeyHandles mask={activeMask} toDisplay={toDisplay} fullDispW={fullDispW} fullDispH={fullDispH} />
      )}
      {angleBadge && (
        <div
          className="pointer-events-none absolute z-(--z-panel) rounded-sm border border-border bg-surface-2/90 px-1.5 py-0.5 text-xs tabular-nums text-foreground"
          style={{ left: angleBadge.x + 14, top: angleBadge.y + 14 }}
        >
          {formatSigned(angleBadge.angle, 0, locale)}°
        </div>
      )}
    </>
  )
}
