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
import { aspectValue, cropGuideLines } from "@/core/render/helpers/crop-math.helper"
import { useAppStore } from "@/app/stores"
import { clamp } from "@/core/helpers"
import { applyDrag, type CropRect, type DragMode } from "../helpers/crop-drag.helper"
import { useCropKeyboard } from "../hooks/use-crop-keyboard.hook"
import { cropInPixels, nudgeCropHandle } from "../helpers/crop-keys.helper"
import { useCropSource } from "../../../hooks/use-crop-source.hook"
import { announce } from "@/shared/components/a11y"
import { useT } from "@/shared/i18n"
import { CropChrome } from "./CropChrome"
import { useEditorStore } from "../../../stores/editor.store"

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
  const crop = useEditorStore(s => s.editSettings.crop)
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

  /**
   * Client coordinates to normalised overlay coordinates.
   * @param clientX - Pointer x.
   * @param clientY - Pointer y.
   * @returns The normalised point.
   */
  const toNorm = (clientX: number, clientY: number) => {
    const el = overlayRef.current
    if (!el) return { x: 0, y: 0 }
    const r = el.getBoundingClientRect()
    if (r.width === 0 || r.height === 0) return { x: 0, y: 0 }
    return { x: (clientX - r.left) / r.width, y: (clientY - r.top) / r.height }
  }

  /**
   * Client coords → overlay-local px (for the cursor-following badge).
   * @param clientX - Pointer x.
   * @param clientY - Pointer y.
   * @returns The point in overlay pixels.
   */
  const toLocalPx = (clientX: number, clientY: number) => {
    const el = overlayRef.current
    if (!el) return { x: 0, y: 0 }
    const r = el.getBoundingClientRect()
    return { x: clientX - r.left, y: clientY - r.top }
  }

  /** Hides the straighten hint for the rest of the session. */
  const dismissHint = () => {
    if (straightenHintSeen) return
    straightenHintSeen = true
    setHintVisible(false)
  }

  useCropKeyboard(dispW, dispH, snapshotRef)

  /** Arrow keys on a focused handle resize the crop from that handle (Shift = 10 px); the result is announced. */
  const source = useCropSource()
  const t = useT()
  /**
   * Moves a handle one step with an arrow key.
   * @param mode - The handle.
   * @param e - The keyboard event.
   */
  const nudge = (mode: Exclude<DragMode, "move">, e: React.KeyboardEvent) => {
    const aspect = aspectValue(crop.aspectRatio, crop.customRatio, imageAspect)
    const next = nudgeCropHandle(
      mode,
      rect,
      e.key,
      e.shiftKey,
      { width: dispW, height: dispH },
      aspect,
      imageAspect
    )
    if (!next) return
    e.preventDefault()
    e.stopPropagation()
    const editor = useEditorStore.getState()
    editor.setAdjustment("crop.enabled", true)
    editor.setAdjustment("crop.rect", next)
    const px = cropInPixels(next, source)
    announce(t("develop.crop.announce", px))
    nudgedHandleRef.current = true
  }
  const nudgedHandleRef = useRef(false)

  // ---- Pointer ------------------------------------------------------------
  /**
   * A pointer-down handler that starts dragging a handle or the whole rect.
   * @param mode - The handle, or move.
   * @returns The handler.
   */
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

  /**
   * Pointerdown on the dimmed area (outside the rect) → straighten.
   * @param e - The pointer event.
   */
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

  /**
   * Resizes, moves or straightens while dragging.
   * @param e - The pointer event.
   */
  const onPointerMove = (e: React.PointerEvent) => {
    const drag = dragRef.current
    if (!drag) return
    const editor = useEditorStore.getState()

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

  /** Ends the drag, committing it when something changed. */
  const onPointerUp = () => {
    const drag = dragRef.current
    dragRef.current = null
    setBadge(null)
    if (!drag?.moved) return
    useEditorStore.getState().commitHistory(drag.kind === "straighten" ? "Straighten" : "Crop")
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
      onKeyUp={e => {
        // One history entry per key press or hold, not per repeat.
        if (nudgedHandleRef.current && e.key.startsWith("Arrow")) {
          nudgedHandleRef.current = false
          useEditorStore.getState().commitHistory("Crop")
        }
      }}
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
        onNudge={nudge}
      />
    </div>
  )
}
