/**
 * Heal / Clone / Red-eye spot overlay (PRD L3.6). Click places a spot; the
 * destination (solid ring) and, for heal/clone, the source (dashed ring) are
 * draggable; Alt+click deletes. Red-eye spots have no donor region, so they
 * show a single ring and nothing to drag it to.
 * Spots live in editSettings.retouch in full-image normalized coordinates.
 */
import { useRef } from "react"
import type { RetouchSpot } from "@/shared/entities/edit-settings"
import { clamp } from "@/core/helpers"
import { uuid } from "@/shared/helpers/uuid.helper"
import { RetouchKeyHandles } from "./RetouchKeyHandles"
import { useEditorStore } from "../../../stores/editor.store"

interface Point {
  x: number
  y: number
}

interface RetouchOverlayProps {
  dispW: number
  dispH: number
  /** Display px width of the FULL image (uncropped). */
  fullDispW: number
  /** Display px height of the FULL image (uncropped). */
  fullDispH: number
  toImage: (clientX: number, clientY: number) => Point
  toDisplay: (p: Point) => Point
}

type Drag = { spotId: string; which: "dst" | "src"; mode: RetouchSpot["mode"] }

const SPOT_HISTORY_LABEL: Record<RetouchSpot["mode"], string> = {
  heal: "Heal spot",
  clone: "Clone spot",
  redeye: "Red eye removal"
}

export function RetouchOverlay({ dispW, dispH, fullDispW, fullDispH, toImage, toDisplay }: RetouchOverlayProps) {
  const activeTool = useEditorStore(s => s.activeTool)
  const retouch = useEditorStore(s => s.editSettings.retouch)
  const brushSize = useEditorStore(s => s.brushSettings.size)
  const brushFeather = useEditorStore(s => s.brushSettings.feather)

  const rootRef = useRef<SVGSVGElement>(null)
  const dragRef = useRef<Drag | null>(null)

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
   * Finds the topmost spot ring (dst first, then src) under the pointer.
   * @param local - The pointer in overlay pixels.
   * @returns The grabbed ring, or null.
   */
  const hitTest = (local: Point): Drag | null => {
    for (let i = retouch.length - 1; i >= 0; i--) {
      const spot = retouch[i]
      const rPx = Math.max(10, spot.radius * fullDispW)
      const dst = toDisplay({ x: spot.dstX, y: spot.dstY })
      if (Math.hypot(local.x - dst.x, local.y - dst.y) <= rPx) {
        return { spotId: spot.id, which: "dst", mode: spot.mode }
      }
      if (spot.mode === "redeye") continue // no source ring to grab
      const src = toDisplay({ x: spot.srcX, y: spot.srcY })
      if (Math.hypot(local.x - src.x, local.y - src.y) <= rPx) {
        return { spotId: spot.id, which: "src", mode: spot.mode }
      }
    }
    return null
  }

  /**
   * Grabs a ring, or places a new spot (heal and clone pick a source automatically).
   * @param e - The pointer event.
   */
  const onPointerDown = (e: React.PointerEvent) => {
    if (e.button !== 0) return
    e.preventDefault()
    const editor = useEditorStore.getState()
    const local = localPoint(e)
    const hit = hitTest(local)

    if (hit && e.altKey) {
      editor.setAdjustment(
        "retouch",
        retouch.filter(s => s.id !== hit.spotId)
      )
      editor.commitHistory("Delete spot")
      return
    }
    if (hit) {
      dragRef.current = hit
    } else {
      const pt = toImage(e.clientX, e.clientY)
      const mode: RetouchSpot["mode"] =
        activeTool === "clone" ? "clone" : activeTool === "redeye" ? "redeye" : "heal"
      const spot: RetouchSpot = {
        id: uuid(),
        mode,
        dstX: pt.x,
        dstY: pt.y,
        // Red-eye reads only dst; pinning src to it keeps the record coherent.
        srcX: mode === "redeye" ? pt.x : clamp(pt.x - 0.04, 0, 1),
        srcY: pt.y,
        radius: fullDispW > 0 ? brushSize / 2 / fullDispW : 0.02,
        feather: brushFeather,
        opacity: 100
      }
      editor.setAdjustment("retouch", [...retouch, spot])
      dragRef.current = { spotId: spot.id, which: "dst", mode }
    }
    rootRef.current?.setPointerCapture(e.pointerId)
  }

  /**
   * Moves the grabbed ring.
   * @param e - The pointer event.
   */
  const onPointerMove = (e: React.PointerEvent) => {
    const drag = dragRef.current
    if (!drag) return
    const pt = toImage(e.clientX, e.clientY)
    const editor = useEditorStore.getState()
    const current = editor.editSettings.retouch
    const next = current.map(s => {
      if (s.id !== drag.spotId) return s
      return drag.which === "dst"
        ? { ...s, dstX: clamp(pt.x, 0, 1), dstY: clamp(pt.y, 0, 1) }
        : { ...s, srcX: clamp(pt.x, 0, 1), srcY: clamp(pt.y, 0, 1) }
    })
    editor.setAdjustment("retouch", next)
  }

  /** Ends the drag and records it as one undo step. */
  const onPointerUp = () => {
    const drag = dragRef.current
    dragRef.current = null
    if (!drag) return
    useEditorStore.getState().commitHistory(SPOT_HISTORY_LABEL[drag.mode])
  }

  return (
    <>
      <svg
        ref={rootRef}
        role="presentation"
        width={dispW}
        height={dispH}
        className="absolute inset-0 z-10 cursor-crosshair touch-none overflow-visible"
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={onPointerUp}
      >
        {retouch.map(spot => {
          const dst = toDisplay({ x: spot.dstX, y: spot.dstY })
          const rPx = Math.max(6, spot.radius * fullDispW)
          if (spot.mode === "redeye") {
            return (
              <circle
                key={spot.id}
                cx={dst.x}
                cy={dst.y}
                r={rPx}
                fill="none"
                stroke="currentColor"
                strokeWidth={1.5}
                opacity={0.95}
                className="text-label-red"
              />
            )
          }
          const src = toDisplay({ x: spot.srcX, y: spot.srcY })
          return (
            <g key={spot.id} className="text-foreground">
              <line
                x1={dst.x}
                y1={dst.y}
                x2={src.x}
                y2={src.y}
                stroke="currentColor"
                strokeWidth={1}
                opacity={0.6}
              />
              <circle
                cx={dst.x}
                cy={dst.y}
                r={rPx}
                fill="none"
                stroke="currentColor"
                strokeWidth={1.5}
                opacity={0.95}
              />
              <circle
                cx={src.x}
                cy={src.y}
                r={rPx}
                fill="none"
                stroke="currentColor"
                strokeWidth={1.5}
                strokeDasharray="4 3"
                opacity={0.7}
              />
            </g>
          )
        })}
      </svg>
      <RetouchKeyHandles spots={retouch} toDisplay={toDisplay} fullDispW={fullDispW} fullDispH={fullDispH} />
    </>
  )
}
