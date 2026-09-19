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
 * Geometry lives in `lib/crop-drag`, keys in `lib/use-crop-keyboard`, drawing in `CropChrome`.
 */
import { useRef, useState } from "react"
import { aspectValue, cropGuideLines } from "@features/image-processing"
import { useAppStore } from "@shared/store"
import { clamp } from "@engine/util"
import { applyDrag, type CropRect, type DragMode } from "../lib/crop-drag"
import { useCropKeyboard } from "../lib/use-crop-keyboard"
import { CropChrome } from "./CropChrome"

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

const MAX_ANGLE = 45
/** Straighten sensitivity: degrees per horizontal pixel dragged. */
const DEG_PER_PX = 0.15

/** Session-scoped: the straighten hint only teaches once. */
let straightenHintSeen = false

export function CropOverlay({ dispW, dispH, imageAspect }: CropOverlayProps) {
  const crop = useAppStore(s => s.editor.editSettings.crop)
  const cropGuide = useAppStore(s => s.ui.cropGuide)
  const overlayRef = useRef<HTMLDivElement>(null)
  const dragRef = useRef<Drag | null>(null)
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

  useCropKeyboard(dispW, dispH, snapshotRef)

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
  const rw = rect.width * dispW
  const rh = rect.height * dispH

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
      <CropChrome
        dispW={dispW}
        dispH={dispH}
        rx={rect.x * dispW}
        ry={rect.y * dispH}
        rw={rw}
        rh={rh}
        guideLines={cropGuideLines(cropGuide, rw, rh)}
        straightening={badge !== null}
        badge={badge}
        hintVisible={hintVisible}
        onStartDrag={startRectDrag}
      />
    </div>
  )
}
