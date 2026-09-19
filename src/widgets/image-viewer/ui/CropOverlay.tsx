/**
 * Interactive crop overlay (PRD L3.7, UID §7.2). Active while the crop tool is
 * selected — the pipeline renders the UNCROPPED image, so overlay coordinates
 * are full-image normalized [0,1].
 *
 * Interaction model (Lightroom-like):
 *  - drag inside the rect       → move
 *  - drag a handle/edge         → resize (aspect lock honored, opposite side anchored)
 *  - drag outside the rect      → straighten (crop.angle, ±45°)
 *  - arrows / shift+arrows      → nudge 1px / 10px
 *  - Enter                      → commit, Escape → revert to the tool-entry snapshot
 */
import { useEffect, useRef, useState } from "react"
import { useAppStore } from "@app/store"
import type { CropAspect, CropGuide } from "@engine/domain/edit-settings"
import {
  ASPECT_PRESETS,
  CROP_GUIDES,
  aspectValue,
  centeredCropRect,
  clampCropRect,
  cropGuideLines
} from "@features/image-processing"
import { cn } from "@shared/lib/cn"
import { clamp } from "@shared/lib/math"
import { Button, Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@shared/ui"

interface CropRect {
  x: number
  y: number
  width: number
  height: number
}

type DragMode = "move" | "nw" | "ne" | "sw" | "se" | "n" | "s" | "e" | "w"

type Drag =
  | {
      kind: "rect"
      mode: DragMode
      startRect: CropRect
      startX: number
      startY: number
      moved: boolean
    }
  | { kind: "straighten"; startAngle: number; startClientX: number; moved: boolean }

interface CropOverlayProps {
  dispW: number
  dispH: number
  /** Full (uncropped) image aspect ratio w/h. */
  imageAspect: number
}

const MIN_SIZE = 0.02
const MAX_ANGLE = 45
/** Straighten sensitivity: degrees per horizontal pixel dragged. */
const DEG_PER_PX = 0.15
/** Fine rotation guide spacing in display px. */
const FINE_GRID_PX = 24

/**
 * Applies an aspect preset: stores it, re-centers the rect on the new ratio and
 * commits. Shared by the crop panel and the viewer's floating toolbar so both
 * behave identically.
 */
export function applyCropAspect(aspect: CropAspect, imageAspect: number, customRatio?: [number, number]): void {
  const { editor } = useAppStore.getState()
  const ratio = customRatio ?? editor.editSettings.crop.customRatio
  editor.setAdjustment("crop.aspectRatio", aspect)
  if (customRatio) editor.setAdjustment("crop.customRatio", customRatio)
  const target = aspectValue(aspect, ratio, imageAspect)
  if (target !== null) {
    editor.setAdjustment("crop.rect", centeredCropRect(target, imageAspect))
  }
  editor.setAdjustment("crop.enabled", true)
  editor.commitHistory(`Crop Aspect ${aspect}`)
}

/** Commits the current crop and leaves the tool. */
export function commitCrop(): void {
  const { editor } = useAppStore.getState()
  editor.setAdjustment("crop.enabled", true)
  editor.commitHistory("Crop")
  editor.setActiveTool("none")
}

function formatAngle(angle: number): string {
  return `${angle > 0 ? "+" : ""}${angle.toFixed(1)}°`
}

/** Computes the new rect for a drag, honoring an optional aspect lock. */
function applyDrag(
  mode: DragMode,
  startRect: CropRect,
  dx: number,
  dy: number,
  aspect: number | null,
  imageAspect: number
): CropRect {
  if (mode === "move") {
    return clampCropRect({ ...startRect, x: startRect.x + dx, y: startRect.y + dy })
  }

  const hasW = mode.includes("w")
  const hasE = mode.includes("e")
  const hasN = mode.includes("n")
  const hasS = mode.includes("s")

  let x0 = startRect.x
  let x1 = startRect.x + startRect.width
  let y0 = startRect.y
  let y1 = startRect.y + startRect.height

  if (hasW) x0 = clamp(startRect.x + dx, 0, x1 - MIN_SIZE)
  if (hasE) x1 = clamp(startRect.x + startRect.width + dx, x0 + MIN_SIZE, 1)
  if (hasN) y0 = clamp(startRect.y + dy, 0, y1 - MIN_SIZE)
  if (hasS) y1 = clamp(startRect.y + startRect.height + dy, y0 + MIN_SIZE, 1)

  let rect: CropRect = { x: x0, y: y0, width: x1 - x0, height: y1 - y0 }

  if (aspect) {
    // In normalized space: heightNorm = widthNorm * imageAspect / aspect
    const heightFor = (w: number) => (w * imageAspect) / aspect
    const widthFor = (h: number) => (h * aspect) / imageAspect

    if ((hasW || hasE) && (hasN || hasS)) {
      // Corner drag: width leads, height follows; re-fit if out of bounds.
      let w = rect.width
      let h = heightFor(w)
      const maxH = hasN ? y1 : 1 - y0
      if (h > maxH) {
        h = maxH
        w = widthFor(h)
      }
      x0 = hasW ? x1 - w : x0
      x1 = hasW ? x1 : x0 + w
      y0 = hasN ? y1 - h : y0
      y1 = hasN ? y1 : y0 + h
      rect = { x: x0, y: y0, width: w, height: h }
    } else if (hasN || hasS) {
      // Horizontal edge: derive width, centered on the original rect.
      let h = rect.height
      let w = widthFor(h)
      if (w > 1) {
        w = 1
        h = heightFor(w)
        y0 = hasN ? y1 - h : y0
        y1 = hasN ? y1 : y0 + h
      }
      const cx = startRect.x + startRect.width / 2
      rect = { x: clamp(cx - w / 2, 0, 1 - w), y: y0, width: w, height: y1 - y0 }
    } else {
      // Vertical edge: derive height, centered on the original rect.
      let w = rect.width
      let h = heightFor(w)
      if (h > 1) {
        h = 1
        w = widthFor(h)
        x0 = hasW ? x1 - w : x0
      }
      const cy = startRect.y + startRect.height / 2
      rect = { x: x0, y: clamp(cy - h / 2, 0, 1 - h), width: w, height: h }
    }
  }

  return clampCropRect(rect)
}

const HANDLE_CURSORS: Record<Exclude<DragMode, "move">, string> = {
  nw: "cursor-nwse-resize",
  se: "cursor-nwse-resize",
  ne: "cursor-nesw-resize",
  sw: "cursor-nesw-resize",
  n: "cursor-ns-resize",
  s: "cursor-ns-resize",
  e: "cursor-ew-resize",
  w: "cursor-ew-resize"
}

/** Session-scoped: the straighten hint only teaches once. */
let straightenHintSeen = false

/**
 * Floating crop toolbar rendered over the viewer stage (not inside the image
 * wrapper, so it never rotates or pans with the photo).
 */
export function CropToolbar({ imageAspect }: { imageAspect: number }) {
  const aspectRatio = useAppStore(s => s.editor.editSettings.crop.aspectRatio)
  const cropGuide = useAppStore(s => s.ui.cropGuide)
  const setCropGuide = useAppStore(s => s.ui.setCropGuide)

  return (
    // Desktop only: on mobile the crop controls live in the bottom-sheet
    // CropPanel (one surface per tool, like every other section), so this
    // floating bar would just duplicate them and crowd the viewer.
    <div className="absolute bottom-3 left-1/2 z-30 hidden -translate-x-1/2 items-center gap-1 rounded-lg border border-panel-border bg-toolbar/90 px-2 py-1 backdrop-blur md:flex">
      <Select value={aspectRatio} onValueChange={v => applyCropAspect(v as CropAspect, imageAspect)}>
        <SelectTrigger className="h-7 w-28 text-xs" aria-label="Crop aspect ratio">
          <SelectValue placeholder="Aspect" />
        </SelectTrigger>
        <SelectContent>
          {ASPECT_PRESETS.map(p => (
            <SelectItem key={p.value} value={p.value} className="text-xs">
              {p.label}
            </SelectItem>
          ))}
          <SelectItem value="custom" className="text-xs">
            Custom
          </SelectItem>
        </SelectContent>
      </Select>
      {/* Guide choice is a viewing preference, not part of the edit — it lives
          in the UI slice and outlives the photo you happened to crop with it. */}
      <Select value={cropGuide} onValueChange={v => setCropGuide(v as CropGuide)}>
        <SelectTrigger className="h-7 w-32 text-xs" aria-label="Crop overlay guide">
          <SelectValue placeholder="Guide" />
        </SelectTrigger>
        <SelectContent>
          {CROP_GUIDES.map(g => (
            <SelectItem key={g.value} value={g.value} className="text-xs">
              {g.label}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
      <Button
        variant="ghost"
        size="sm"
        className="h-7 px-2 text-xs"
        onClick={() => useAppStore.getState().editor.resetPanelSettings("crop")}
      >
        Reset
      </Button>
      <Button variant="secondary" size="sm" className="h-7 px-2 text-xs" onClick={commitCrop}>
        Done
      </Button>
    </div>
  )
}

export function CropOverlay({ dispW, dispH, imageAspect }: CropOverlayProps) {
  const crop = useAppStore(s => s.editor.editSettings.crop)
  const cropGuide = useAppStore(s => s.ui.cropGuide)
  const overlayRef = useRef<HTMLDivElement>(null)
  const dragRef = useRef<Drag | null>(null)
  const nudgedRef = useRef(false)
  /** Angle readout shown next to the cursor while straightening (overlay px). */
  const [badge, setBadge] = useState<{ x: number; y: number; angle: number } | null>(null)
  const [hintVisible, setHintVisible] = useState(!straightenHintSeen)

  // Snapshot of the crop as it was when the tool was entered — Escape restores it.
  const snapshotRef = useRef({
    rect: { ...crop.rect },
    angle: crop.angle,
    enabled: crop.enabled
  })

  const rect = crop.rect

  const toNorm = (clientX: number, clientY: number) => {
    const el = overlayRef.current
    if (!el) return { x: 0, y: 0 }
    const r = el.getBoundingClientRect()
    if (r.width === 0 || r.height === 0) return { x: 0, y: 0 }
    return { x: (clientX - r.left) / r.width, y: (clientY - r.top) / r.height }
  }

  /** Client coords → overlay-local px (for the cursor-following badge). */
  const toLocalPx = (clientX: number, clientY: number) => {
    const el = overlayRef.current
    if (!el) return { x: 0, y: 0 }
    const r = el.getBoundingClientRect()
    return { x: clientX - r.left, y: clientY - r.top }
  }

  const dismissHint = () => {
    if (straightenHintSeen) return
    straightenHintSeen = true
    setHintVisible(false)
  }

  // ---- Keyboard (crop tool only; this overlay is mounted only then) --------
  useEffect(() => {
    const ignores = (t: EventTarget | null) =>
      t instanceof HTMLElement &&
      (t.tagName === "INPUT" ||
        t.tagName === "TEXTAREA" ||
        t.isContentEditable ||
        t.closest('button, [role="listbox"], [role="dialog"]') !== null)

    const onKeyDown = (e: KeyboardEvent) => {
      if (ignores(e.target)) return
      const { editor } = useAppStore.getState()

      if (e.key === "Enter") {
        e.preventDefault()
        commitCrop()
        return
      }
      if (e.key === "Escape") {
        e.preventDefault()
        const snap = snapshotRef.current
        editor.setAdjustment("crop.rect", { ...snap.rect })
        editor.setAdjustment("crop.angle", snap.angle)
        editor.setAdjustment("crop.enabled", snap.enabled)
        editor.setActiveTool("none")
        return
      }

      const step = e.shiftKey ? 10 : 1
      let dxPx = 0
      let dyPx = 0
      if (e.key === "ArrowLeft") dxPx = -step
      else if (e.key === "ArrowRight") dxPx = step
      else if (e.key === "ArrowUp") dyPx = -step
      else if (e.key === "ArrowDown") dyPx = step
      else return

      e.preventDefault()
      const cur = editor.editSettings.crop.rect
      const next = clampCropRect({
        ...cur,
        x: cur.x + (dispW > 0 ? dxPx / dispW : 0),
        y: cur.y + (dispH > 0 ? dyPx / dispH : 0)
      })
      nudgedRef.current = true
      editor.setAdjustment("crop.enabled", true)
      editor.setAdjustment("crop.rect", next)
    }

    // One history entry per key press/hold rather than per repeat.
    const onKeyUp = (e: KeyboardEvent) => {
      if (!nudgedRef.current) return
      if (!e.key.startsWith("Arrow")) return
      nudgedRef.current = false
      useAppStore.getState().editor.commitHistory("Crop")
    }

    window.addEventListener("keydown", onKeyDown)
    window.addEventListener("keyup", onKeyUp)
    return () => {
      window.removeEventListener("keydown", onKeyDown)
      window.removeEventListener("keyup", onKeyUp)
    }
  }, [dispW, dispH])

  // ---- Pointer ------------------------------------------------------------
  const startRectDrag = (mode: DragMode) => (e: React.PointerEvent) => {
    if (e.button !== 0) return
    e.preventDefault()
    e.stopPropagation()
    const p = toNorm(e.clientX, e.clientY)
    dragRef.current = {
      kind: "rect",
      mode,
      startRect: { ...rect },
      startX: p.x,
      startY: p.y,
      moved: false
    }
    overlayRef.current?.setPointerCapture(e.pointerId)
  }

  /** Pointerdown on the dimmed area (outside the rect) → straighten. */
  const startStraighten = (e: React.PointerEvent) => {
    if (e.button !== 0) return
    e.preventDefault()
    dragRef.current = {
      kind: "straighten",
      startAngle: crop.angle,
      startClientX: e.clientX,
      moved: false
    }
    overlayRef.current?.setPointerCapture(e.pointerId)
    const p = toLocalPx(e.clientX, e.clientY)
    setBadge({ x: p.x, y: p.y, angle: crop.angle })
  }

  const onPointerMove = (e: React.PointerEvent) => {
    const drag = dragRef.current
    if (!drag) return
    const { editor } = useAppStore.getState()

    if (drag.kind === "straighten") {
      const angle = clamp(drag.startAngle + (e.clientX - drag.startClientX) * DEG_PER_PX, -MAX_ANGLE, MAX_ANGLE)
      if (!drag.moved) {
        drag.moved = true
        dismissHint()
        editor.setAdjustment("crop.enabled", true)
      }
      editor.setAdjustment("crop.angle", angle)
      const p = toLocalPx(e.clientX, e.clientY)
      setBadge({ x: p.x, y: p.y, angle })
      return
    }

    const p = toNorm(e.clientX, e.clientY)
    const aspect = aspectValue(crop.aspectRatio, crop.customRatio, imageAspect)
    const next = applyDrag(drag.mode, drag.startRect, p.x - drag.startX, p.y - drag.startY, aspect, imageAspect)
    if (!drag.moved) {
      drag.moved = true
      editor.setAdjustment("crop.enabled", true)
    }
    editor.setAdjustment("crop.rect", next)
  }

  const onPointerUp = () => {
    const drag = dragRef.current
    dragRef.current = null
    setBadge(null)
    if (!drag?.moved) return
    useAppStore.getState().editor.commitHistory(drag.kind === "straighten" ? "Straighten" : "Crop")
  }

  // ---- Geometry (display px) ---------------------------------------------
  const rx = rect.x * dispW
  const ry = rect.y * dispH
  const rw = rect.width * dispW
  const rh = rect.height * dispH

  const straightening = badge !== null
  const guideLines = cropGuideLines(cropGuide, rw, rh)
  const fineCols = straightening
    ? Array.from({ length: Math.max(0, Math.ceil(rw / FINE_GRID_PX) - 1) }, (_, i) => (i + 1) * FINE_GRID_PX)
    : []
  const fineRows = straightening
    ? Array.from({ length: Math.max(0, Math.ceil(rh / FINE_GRID_PX) - 1) }, (_, i) => (i + 1) * FINE_GRID_PX)
    : []

  const handles: Array<{ mode: Exclude<DragMode, "move">; left: number; top: number }> = [
    { mode: "nw", left: rx, top: ry },
    { mode: "n", left: rx + rw / 2, top: ry },
    { mode: "ne", left: rx + rw, top: ry },
    { mode: "e", left: rx + rw, top: ry + rh / 2 },
    { mode: "se", left: rx + rw, top: ry + rh },
    { mode: "s", left: rx + rw / 2, top: ry + rh },
    { mode: "sw", left: rx, top: ry + rh },
    { mode: "w", left: rx, top: ry + rh / 2 }
  ]

  const edges: Array<{ mode: Exclude<DragMode, "move">; style: React.CSSProperties; cls: string }> = [
    {
      mode: "n",
      style: { left: rx + 10, top: ry - 6, width: Math.max(0, rw - 20), height: 12 },
      cls: "cursor-ns-resize"
    },
    {
      mode: "s",
      style: { left: rx + 10, top: ry + rh - 6, width: Math.max(0, rw - 20), height: 12 },
      cls: "cursor-ns-resize"
    },
    {
      mode: "w",
      style: { left: rx - 6, top: ry + 10, width: 12, height: Math.max(0, rh - 20) },
      cls: "cursor-ew-resize"
    },
    {
      mode: "e",
      style: { left: rx + rw - 6, top: ry + 10, width: 12, height: Math.max(0, rh - 20) },
      cls: "cursor-ew-resize"
    }
  ]

  return (
    <div
      ref={overlayRef}
      role="presentation"
      className="absolute inset-0 z-10 cursor-crosshair touch-none"
      onPointerDown={startStraighten}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
      onPointerCancel={onPointerUp}
    >
      {/* Dim outside the crop rect (pointer-transparent → drags reach the root) */}
      <div
        className="pointer-events-none absolute bg-background/60"
        style={{ left: 0, top: 0, width: dispW, height: ry }}
      />
      <div
        className="pointer-events-none absolute bg-background/60"
        style={{ left: 0, top: ry + rh, width: dispW, height: Math.max(0, dispH - ry - rh) }}
      />
      <div
        className="pointer-events-none absolute bg-background/60"
        style={{ left: 0, top: ry, width: rx, height: rh }}
      />
      <div
        className="pointer-events-none absolute bg-background/60"
        style={{ left: rx + rw, top: ry, width: Math.max(0, dispW - rx - rw), height: rh }}
      />

      {/* Crop rect border + inner move area */}
      <div
        className="absolute cursor-move border border-foreground/90"
        style={{ left: rx, top: ry, width: rw, height: rh }}
        onPointerDown={startRectDrag("move")}
      >
        {/* Composition guide (PRD §4.4.7) — one SVG so the diagonal and
            triangle guides can draw arbitrary lines, not just axis-aligned. */}
        <svg
          aria-hidden
          className="pointer-events-none absolute inset-0 h-full w-full overflow-visible"
          viewBox={`0 0 ${Math.max(rw, 1)} ${Math.max(rh, 1)}`}
          preserveAspectRatio="none"
        >
          {guideLines.map((line, i) => (
            <line
              key={i}
              x1={line.x1}
              y1={line.y1}
              x2={line.x2}
              y2={line.y2}
              stroke="currentColor"
              strokeWidth={1}
              vectorEffect="non-scaling-stroke"
              className="text-foreground/40"
            />
          ))}
        </svg>
        {/* Fine guide grid while straightening (~24px) */}
        {fineCols.map(px => (
          <div
            key={`fv${px}`}
            className="pointer-events-none absolute top-0 h-full w-px bg-foreground/20"
            style={{ left: px }}
          />
        ))}
        {fineRows.map(px => (
          <div
            key={`fh${px}`}
            className="pointer-events-none absolute left-0 h-px w-full bg-foreground/20"
            style={{ top: px }}
          />
        ))}
      </div>

      {/* Edge drag zones (12px hit area) */}
      {edges.map(edge => (
        <div
          key={edge.mode}
          className={`absolute ${edge.cls}`}
          style={edge.style}
          onPointerDown={startRectDrag(edge.mode)}
        />
      ))}

      {/* Corner + edge handles: 16px hit area, 10px visual */}
      {handles.map(h => (
        <div
          key={h.mode}
          className={`absolute flex h-4 w-4 -translate-x-1/2 -translate-y-1/2 items-center justify-center ${HANDLE_CURSORS[h.mode]}`}
          style={{ left: h.left, top: h.top }}
          onPointerDown={startRectDrag(h.mode)}
        >
          <span aria-hidden="true" className="h-2.5 w-2.5 border border-background bg-foreground" />
        </div>
      ))}

      {/* Live angle readout next to the cursor */}
      {badge && (
        <div
          className="pointer-events-none absolute z-20 rounded border border-panel-border bg-toolbar/90 px-1.5 py-0.5 font-mono text-[10px] text-foreground backdrop-blur"
          style={{ left: badge.x + 14, top: badge.y + 14 }}
        >
          {formatAngle(badge.angle)}
        </div>
      )}

      {/* One-time hint */}
      <div
        className={cn(
          "pointer-events-none absolute left-1/2 top-2 -translate-x-1/2 rounded bg-toolbar/80 px-2 py-0.5 text-[10px] text-muted-foreground backdrop-blur transition-opacity duration-500",
          hintVisible ? "opacity-100" : "opacity-0"
        )}
      >
        Drag outside the crop to straighten
      </div>
    </div>
  )
}
