/**
 * Interactive gizmos for brush / linear / radial masks (PRD L3.5, UID §7.3).
 * Coordinates are stored in FULL-image normalized space; the parent supplies
 * converters that account for zoom, pan and an applied crop.
 */
import { useRef, useState } from "react"
import { useAppStore } from "@app/store"
import type { BrushStroke } from "@entities/mask"

interface Point {
  x: number
  y: number
}

interface MaskGizmosProps {
  dispW: number
  dispH: number
  /** Display px width/height of the FULL image (uncropped). */
  fullDispW: number
  fullDispH: number
  /** Pointer client coords → full-image normalized coords. */
  toImage: (clientX: number, clientY: number) => Point
  /** Full-image normalized coords → display px inside the canvas box. */
  toDisplay: (p: Point) => Point
}

type Drag =
  | { kind: "brush" }
  | { kind: "linear"; target: "p0" | "p1" | "new"; maskId: string; moved: boolean }
  | { kind: "radial"; target: "move" | "rx" | "ry" | "new"; maskId: string; moved: boolean }

/** Returns the id of the active mask of `kind`, creating one if needed. */
function ensureMask(kind: "brush" | "linear" | "radial"): string | null {
  const { editor } = useAppStore.getState()
  const active = editor.masks.find(m => m.id === editor.activeMaskId)
  if (active?.kind === kind) return active.id
  editor.addMask(kind)
  const after = useAppStore.getState().editor
  const created = after.masks.find(m => m.id === after.activeMaskId)
  return created?.kind === kind ? created.id : null
}

export function MaskGizmos({ dispW, dispH, fullDispW, fullDispH, toImage, toDisplay }: MaskGizmosProps) {
  const activeTool = useAppStore(s => s.editor.activeTool)
  const activeMaskId = useAppStore(s => s.editor.activeMaskId)
  const masks = useAppStore(s => s.editor.masks)
  const brushSettings = useAppStore(s => s.editor.brushSettings)

  const rootRef = useRef<SVGSVGElement>(null)
  const dragRef = useRef<Drag | null>(null)
  const lastScreenRef = useRef<Point | null>(null)
  const [livePoints, setLivePoints] = useState<Point[] | null>(null)
  const [cursor, setCursor] = useState<Point | null>(null)

  const interactive = activeTool === "brush" || activeTool === "linear" || activeTool === "radial"
  const activeMask = masks.find(m => m.id === activeMaskId) ?? null

  const localPoint = (e: React.PointerEvent): Point => {
    const r = rootRef.current?.getBoundingClientRect()
    if (!r) return { x: 0, y: 0 }
    return { x: e.clientX - r.left, y: e.clientY - r.top }
  }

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
      const mask = activeMask?.kind === "linear" ? activeMask : null
      let target: "p0" | "p1" | "new" = "new"
      let maskId = mask?.id ?? null
      if (mask) {
        const p0 = toDisplay({ x: mask.x0, y: mask.y0 })
        const p1 = toDisplay({ x: mask.x1, y: mask.y1 })
        if (Math.hypot(local.x - p0.x, local.y - p0.y) < 12) target = "p0"
        else if (Math.hypot(local.x - p1.x, local.y - p1.y) < 12) target = "p1"
      }
      if (target === "new") {
        maskId = ensureMask("linear")
        if (!maskId) return
        useAppStore.getState().editor.updateMask(maskId, { x0: pt.x, y0: pt.y, x1: pt.x, y1: pt.y })
      }
      if (!maskId) return
      dragRef.current = { kind: "linear", target, maskId, moved: target === "new" }
    } else if (activeTool === "radial") {
      const mask = activeMask?.kind === "radial" ? activeMask : null
      let target: "move" | "rx" | "ry" | "new" = "new"
      let maskId = mask?.id ?? null
      if (mask) {
        const c = toDisplay({ x: mask.cx, y: mask.cy })
        const rxPx = mask.rx * fullDispW
        const ryPx = mask.ry * fullDispH
        if (Math.hypot(local.x - (c.x + rxPx), local.y - c.y) < 12) target = "rx"
        else if (Math.hypot(local.x - c.x, local.y - (c.y + ryPx)) < 12) target = "ry"
        else if (rxPx > 0 && ryPx > 0 && ((local.x - c.x) / rxPx) ** 2 + ((local.y - c.y) / ryPx) ** 2 <= 1) {
          target = "move"
        }
      }
      if (target === "new") {
        maskId = ensureMask("radial")
        if (!maskId) return
        useAppStore.getState().editor.updateMask(maskId, { cx: pt.x, cy: pt.y, rx: 0.01, ry: 0.01 })
      }
      if (!maskId) return
      dragRef.current = { kind: "radial", target, maskId, moved: target === "new" }
    }
    try {
      rootRef.current?.setPointerCapture(e.pointerId)
    } catch {
      /* capture unavailable (synthetic/stale pointer) — drag still tracks via bubbling */
    }
  }

  const onPointerMove = (e: React.PointerEvent) => {
    const local = localPoint(e)
    setCursor(local)
    const drag = dragRef.current
    if (!drag) return
    const pt = toImage(e.clientX, e.clientY)
    const { editor } = useAppStore.getState()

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
      const mask = editor.masks.find(m => m.id === drag.maskId)
      if (!mask || mask.kind !== "radial") return
      drag.moved = true
      if (drag.target === "move") {
        editor.updateMask(drag.maskId, { cx: pt.x, cy: pt.y })
      } else if (drag.target === "rx") {
        editor.updateMask(drag.maskId, { rx: Math.max(0.005, Math.abs(pt.x - mask.cx)) })
      } else if (drag.target === "ry") {
        editor.updateMask(drag.maskId, { ry: Math.max(0.005, Math.abs(pt.y - mask.cy)) })
      } else {
        editor.updateMask(drag.maskId, {
          rx: Math.max(0.005, Math.abs(pt.x - mask.cx)),
          ry: Math.max(0.005, Math.abs(pt.y - mask.cy))
        })
      }
    }
  }

  const onPointerUp = () => {
    const drag = dragRef.current
    dragRef.current = null
    if (!drag) return
    const { editor } = useAppStore.getState()

    if (drag.kind === "brush") {
      const points = livePoints
      setLivePoints(null)
      lastScreenRef.current = null
      const maskId = editor.activeMaskId
      const mask = editor.masks.find(m => m.id === maskId)
      if (!points || points.length === 0 || !mask || mask.kind !== "brush" || !maskId) return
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

  // ---- Rendering --------------------------------------------------------

  const renderLinear = () => {
    if (activeMask?.kind !== "linear") return null
    const p0 = toDisplay({ x: activeMask.x0, y: activeMask.y0 })
    const p1 = toDisplay({ x: activeMask.x1, y: activeMask.y1 })
    const len = Math.hypot(p1.x - p0.x, p1.y - p0.y)
    const nx = len > 0 ? -(p1.y - p0.y) / len : 1
    const ny = len > 0 ? (p1.x - p0.x) / len : 0
    const G = 4000
    return (
      <g className="text-status-info">
        {len > 0 && (
          <>
            <line
              x1={p0.x - nx * G}
              y1={p0.y - ny * G}
              x2={p0.x + nx * G}
              y2={p0.y + ny * G}
              stroke="currentColor"
              strokeWidth={1}
              strokeDasharray="6 4"
              opacity={0.7}
            />
            <line
              x1={p1.x - nx * G}
              y1={p1.y - ny * G}
              x2={p1.x + nx * G}
              y2={p1.y + ny * G}
              stroke="currentColor"
              strokeWidth={1}
              strokeDasharray="6 4"
              opacity={0.7}
            />
          </>
        )}
        <line x1={p0.x} y1={p0.y} x2={p1.x} y2={p1.y} stroke="currentColor" strokeWidth={1.5} />
        <circle cx={p0.x} cy={p0.y} r={6} fill="currentColor" stroke="currentColor" />
        <circle cx={p1.x} cy={p1.y} r={6} fill="none" stroke="currentColor" strokeWidth={2} />
      </g>
    )
  }

  const renderRadial = () => {
    if (activeMask?.kind !== "radial") return null
    const c = toDisplay({ x: activeMask.cx, y: activeMask.cy })
    const rxPx = activeMask.rx * fullDispW
    const ryPx = activeMask.ry * fullDispH
    return (
      <g
        className="text-status-info"
        transform={activeMask.angle ? `rotate(${activeMask.angle} ${c.x} ${c.y})` : undefined}
      >
        <ellipse cx={c.x} cy={c.y} rx={rxPx} ry={ryPx} fill="none" stroke="currentColor" strokeWidth={1.5} />
        <circle cx={c.x} cy={c.y} r={3} fill="currentColor" />
        <circle cx={c.x + rxPx} cy={c.y} r={6} fill="none" stroke="currentColor" strokeWidth={2} />
        <circle cx={c.x} cy={c.y + ryPx} r={6} fill="none" stroke="currentColor" strokeWidth={2} />
      </g>
    )
  }

  const renderBrush = () => {
    if (activeTool !== "brush") return null
    return (
      <g>
        {livePoints && livePoints.length > 0 && (
          <polyline
            points={livePoints
              .map(p => {
                const d = toDisplay(p)
                return `${d.x},${d.y}`
              })
              .join(" ")}
            fill="none"
            stroke="currentColor"
            strokeWidth={brushSettings.size}
            strokeLinecap="round"
            strokeLinejoin="round"
            className={brushSettings.erase ? "text-status-error" : "text-status-info"}
            opacity={0.45}
          />
        )}
        {cursor &&
          (() => {
            // Two concentric rings, Lightroom-style: the outer ring is the brush
            // edge (full size), the inner ring marks the hard core — the gap
            // between them visualises the feathered falloff. feather 0 → rings
            // coincide (hard brush); feather 100 → inner collapses to the centre.
            const outer = Math.max(2, brushSettings.size / 2)
            const inner = Math.max(0, outer * (1 - brushSettings.feather / 100))
            const ring = brushSettings.erase ? "text-status-error" : "text-foreground"
            return (
              <g className={ring}>
                {/* Dark backing so both rings read on any background. */}
                <circle
                  cx={cursor.x}
                  cy={cursor.y}
                  r={outer}
                  fill="none"
                  stroke="#000"
                  strokeWidth={3}
                  opacity={0.3}
                />
                <circle
                  cx={cursor.x}
                  cy={cursor.y}
                  r={outer}
                  fill="none"
                  stroke="currentColor"
                  strokeWidth={1.25}
                  opacity={0.95}
                />
                {brushSettings.feather > 1 && inner > 1 && (
                  <circle
                    cx={cursor.x}
                    cy={cursor.y}
                    r={inner}
                    fill="none"
                    stroke="currentColor"
                    strokeWidth={1}
                    opacity={0.65}
                    strokeDasharray="3 3"
                  />
                )}
              </g>
            )
          })()}
      </g>
    )
  }

  return (
    <svg
      ref={rootRef}
      role="presentation"
      width={dispW}
      height={dispH}
      className={`absolute inset-0 z-10 overflow-visible touch-none ${interactive ? (activeTool === "brush" ? "cursor-none" : "cursor-crosshair") : "pointer-events-none"}`}
      style={{ pointerEvents: interactive ? "auto" : "none" }}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
      onPointerCancel={onPointerUp}
      onPointerLeave={() => setCursor(null)}
    >
      {renderLinear()}
      {renderRadial()}
      {renderBrush()}
    </svg>
  )
}
