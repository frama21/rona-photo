/**
 * Interactive gizmos for brush / linear / radial masks (PRD L3.5, UID §7.3).
 * Coordinates are stored in FULL-image normalized space; the parent supplies
 * converters that account for zoom, pan and an applied crop.
 */
import { useId, useRef, useState } from "react"
import { useAppStore } from "@app/store"
import type { BrushStroke } from "@engine/domain/masks"
import { formatSigned } from "@shared/lib/format"
import { degToRad, normalizeAngleDeg } from "@shared/lib/math"

interface Point {
  x: number
  y: number
}

/** Display-px gap between the radial ellipse's top and its rotate handle. */
const ROTATE_HANDLE_GAP = 22

/**
 * Rotates a screen-space delta (e.g. pointer − pivot) by angleDeg, using the
 * same convention the shaders and <g transform="rotate(deg)"> share: positive
 * angle sweeps +x toward +y (clockwise on screen). Pass -mask.angle to bring
 * a world delta into the ellipse's local, unrotated frame — mirrors the
 * shaders' own `d = rotate(d, -angleRad)`.
 */
function rotateDelta(d: Point, angleDeg: number): Point {
  const rad = degToRad(angleDeg)
  const cos = Math.cos(rad)
  const sin = Math.sin(rad)
  return { x: d.x * cos - d.y * sin, y: d.x * sin + d.y * cos }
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
  | { kind: "radial"; target: "move" | "rx" | "ry" | "rotate" | "new"; maskId: string; moved: boolean }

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

  const featherFilterId = useId()
  const rootRef = useRef<SVGSVGElement>(null)
  const dragRef = useRef<Drag | null>(null)
  const lastScreenRef = useRef<Point | null>(null)
  const [livePoints, setLivePoints] = useState<Point[] | null>(null)
  const [cursor, setCursor] = useState<Point | null>(null)
  const [angleBadge, setAngleBadge] = useState<{ x: number; y: number; angle: number } | null>(null)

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
      let target: "move" | "rx" | "ry" | "rotate" | "new" = "new"
      let maskId = mask?.id ?? null
      if (mask) {
        const c = toDisplay({ x: mask.cx, y: mask.cy })
        const rxPx = mask.rx * fullDispW
        const ryPx = mask.ry * fullDispH
        // Un-rotate the pointer into the ellipse's local (unrotated) frame so
        // hit tests can compare against the same fixed positions renderRadial()
        // draws before its <g rotate(...)> wrapper spins them into view.
        const d = rotateDelta({ x: local.x - c.x, y: local.y - c.y }, -mask.angle)
        const rotateLocalY = -(ryPx + ROTATE_HANDLE_GAP)
        if (Math.hypot(d.x, d.y - rotateLocalY) < 12) target = "rotate"
        else if (Math.hypot(d.x - rxPx, d.y) < 12) target = "rx"
        else if (Math.hypot(d.x, d.y - ryPx) < 12) target = "ry"
        else if (rxPx > 0 && ryPx > 0 && (d.x / rxPx) ** 2 + (d.y / ryPx) ** 2 <= 1) target = "move"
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
      const c = toDisplay({ x: mask.cx, y: mask.cy })
      if (drag.target === "move") {
        editor.updateMask(drag.maskId, { cx: pt.x, cy: pt.y })
      } else if (drag.target === "rotate") {
        // Absolute angle from the fixed center every move (matching
        // ColorWheel's atan2-around-fixed-center pattern), not incremental —
        // computed in DISPLAY space (local/c), which is isotropic (a uniform
        // rescale of image space), unlike normalized cx/cy which are scaled
        // independently per axis and would shear a rotation on a non-square
        // image — same trap the shader's own rotation math had to avoid. The
        // handle's local rest position is "up" (-90°), so +90 makes the
        // handle track the cursor with no jump at angle=0.
        const angle = normalizeAngleDeg(Math.atan2(local.y - c.y, local.x - c.x) * (180 / Math.PI) + 90)
        editor.updateMask(drag.maskId, { angle })
        setAngleBadge({ x: local.x, y: local.y, angle })
      } else {
        // Un-rotate the DISPLAY-space delta (isotropic) into the ellipse's
        // local frame, then convert to normalized rx/ry — mirrors the
        // shader's own "rotate in isotropic units, then apply the per-axis
        // normalized scale" order (maskValue() in shaders.ts). rx/ry/new all
        // resolve the same way; for a brand-new mask angle is always 0, so
        // rotateDelta is a no-op there.
        const d = rotateDelta({ x: local.x - c.x, y: local.y - c.y }, -mask.angle)
        if (drag.target === "rx") {
          editor.updateMask(drag.maskId, { rx: Math.max(0.005, Math.abs(d.x) / fullDispW) })
        } else if (drag.target === "ry") {
          editor.updateMask(drag.maskId, { ry: Math.max(0.005, Math.abs(d.y) / fullDispH) })
        } else {
          editor.updateMask(drag.maskId, {
            rx: Math.max(0.005, Math.abs(d.x) / fullDispW),
            ry: Math.max(0.005, Math.abs(d.y) / fullDispH)
          })
        }
      }
    }
  }

  const onPointerUp = () => {
    const drag = dragRef.current
    dragRef.current = null
    setAngleBadge(null)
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
    const rotateY = c.y - ryPx - ROTATE_HANDLE_GAP
    const rotating = dragRef.current?.kind === "radial" && dragRef.current.target === "rotate"
    return (
      <g
        className="text-status-info"
        transform={activeMask.angle ? `rotate(${activeMask.angle} ${c.x} ${c.y})` : undefined}
      >
        <ellipse cx={c.x} cy={c.y} rx={rxPx} ry={ryPx} fill="none" stroke="currentColor" strokeWidth={1.5} />
        <circle cx={c.x} cy={c.y} r={3} fill="currentColor" />
        <circle cx={c.x + rxPx} cy={c.y} r={6} fill="none" stroke="currentColor" strokeWidth={2} />
        <circle cx={c.x} cy={c.y + ryPx} r={6} fill="none" stroke="currentColor" strokeWidth={2} />
        <line
          x1={c.x}
          y1={c.y - ryPx}
          x2={c.x}
          y2={rotateY}
          stroke="currentColor"
          strokeWidth={1}
          strokeDasharray="2 2"
          opacity={0.6}
        />
        <circle
          cx={c.x}
          cy={rotateY}
          r={6}
          fill={rotating ? "currentColor" : "none"}
          stroke="currentColor"
          strokeWidth={2}
          className="cursor-grab"
          onDoubleClick={e => {
            e.stopPropagation()
            const { editor } = useAppStore.getState()
            editor.updateMask(activeMask.id, { angle: 0 })
            editor.commitHistory("Mask Angle 0°")
          }}
        />
      </g>
    )
  }

  const renderBrush = () => {
    if (activeTool !== "brush") return null
    // Flow is the stamp's peak alpha in brush-raster.ts (floored at 5% so a
    // stroke is never truly invisible); mirror that here scaled for on-screen
    // visibility so dragging the Flow slider visibly changes the live trail.
    const flowOpacity = Math.max(brushSettings.flow / 100, 0.08) * 0.7
    // The committed raster gives a stroke's cross-section a LINEAR ramp from
    // full strength at r = size/2 * hardness * 0.9 down to 0 at r = size/2
    // (see rasterizeStrokeCoverage in brush-raster.ts — mirrors the
    // inner-ring cursor radius below). A linear ramp of width W is exactly
    // what a hard step looks like after a W-wide box blur, and a box filter
    // of width W has standard deviation W/sqrt(12); using that same std
    // deviation for this SVG feGaussianBlur is the closest single-number
    // Gaussian match to the real falloff shape, so the live-drag preview
    // doesn't visibly "snap" narrower the instant the stroke commits. Still
    // an approximation (Gaussian vs. linear-ramp profile), not a promise of
    // pixel-identical edges.
    const brushHardness = 1 - brushSettings.feather / 100
    const featherWidthPx = (brushSettings.size / 2) * (1 - brushHardness * 0.9)
    const featherBlur = featherWidthPx / Math.sqrt(12)
    return (
      <g>
        {livePoints && livePoints.length > 0 && (
          <>
            <defs>
              {/* userSpaceOnUse with an explicit region, not the objectBoundingBox
                  default: a mostly-straight (or perfectly vertical/horizontal)
                  polyline has a near-zero-width geometry bbox — which excludes
                  stroke-width entirely — so a percentage-based filter region
                  clips the blurred stroke down to a thin, sharp-edged sliver
                  instead of a soft trail. Sizing it to the whole canvas avoids
                  ever computing (and getting wrong) a per-stroke bounding box. */}
              <filter id={featherFilterId} filterUnits="userSpaceOnUse" x={0} y={0} width={dispW} height={dispH}>
                <feGaussianBlur stdDeviation={featherBlur} />
              </filter>
            </defs>
            <polyline
              points={livePoints
                .map(p => {
                  const d = toDisplay(p)
                  return `${d.x},${d.y}`
                })
                .join(" ")}
              fill="none"
              // Paint strokes preview in the same red as the real mask
              // overlay (shaders.ts's fixed vec3(1.0,0.15,0.15) tint, not a
              // themed token) so the live trail never implies a different
              // result than what actually gets painted. Erase previews in a
              // neutral color instead, since it removes rather than adds.
              stroke={brushSettings.erase ? "currentColor" : "rgb(255, 38, 38)"}
              strokeWidth={brushSettings.size}
              strokeLinecap="round"
              strokeLinejoin="round"
              strokeOpacity={flowOpacity}
              filter={`url(#${featherFilterId})`}
              className={brushSettings.erase ? "text-foreground" : undefined}
            />
          </>
        )}
        {cursor && (
          <>
            {/* Outer ring: full brush extent, including the feathered falloff. */}
            <circle
              cx={cursor.x}
              cy={cursor.y}
              r={Math.max(2, brushSettings.size / 2)}
              fill="none"
              stroke="currentColor"
              strokeWidth={1}
              className="text-foreground"
              opacity={0.4}
            />
            {/* Inner ring: the hard, full-strength core — same falloff math as
                the real stamp in brush-raster.ts, so the cursor never lies
                about what a stroke will actually look like. */}
            <circle
              cx={cursor.x}
              cy={cursor.y}
              r={Math.max(1, (brushSettings.size / 2) * (1 - brushSettings.feather / 100) * 0.9)}
              fill="none"
              stroke="currentColor"
              strokeWidth={1.5}
              className="text-foreground"
              opacity={0.9}
            />
          </>
        )}
      </g>
    )
  }

  return (
    <>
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
      {angleBadge && (
        <div
          className="pointer-events-none absolute z-20 rounded border border-panel-border bg-toolbar/90 px-1.5 py-0.5 font-mono text-[10px] text-foreground backdrop-blur"
          style={{ left: angleBadge.x + 14, top: angleBadge.y + 14 }}
        >
          {formatSigned(angleBadge.angle, 0)}°
        </div>
      )}
    </>
  )
}
