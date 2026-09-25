/** Input side of the Develop viewer: Space-to-pan, Escape, twist "peek" rotation, transform-pulse cue, touch gestures. */
import { useEffect, useRef, useState, type RefObject } from "react"
import { DESKTOP_QUERY } from "@/app/config/breakpoints.config"
import { useImageGestures } from "@/shared/hooks/use-image-gestures.hook"
import { navigateBy } from "../helpers/navigate-by.helper"
import { onTransformPulse } from "../helpers/transform-pulse.helper"
import type { ViewerGeometry } from "./use-viewer-geometry.hook"
import { useEditorStore } from "../../../stores/editor.store"

/** A finger held still this long on the photo shows the original; moving past the slop is a pan/pinch instead. */
const PEEK_DELAY_MS = 250
const PEEK_SLOP_PX = 10

interface ViewerInput {
  spaceDown: boolean
  /** View-only rotation from a two-finger twist (never an edit) and whether it is easing back to 0. */
  viewRotation: number
  rotateEaseBack: boolean
  /** Touch long-press quick-rating menu anchor, or null when closed. */
  quickMenu: { x: number; y: number } | null
  closeQuickMenu: () => void
  /** The visible alternative to the long-press: open the same menu from a button. */
  openQuickMenu: (anchor: { x: number; y: number }) => void
}

/**
 * Viewer keyboard and touch input: Space to pan, two-finger rotate peek, and the long-press quick-rating menu.
 * @param opts - The stage and canvas refs, and whether a tool owns the pointer.
 * @returns Pan, rotation and quick-menu state.
 */
export function useViewerInput(opts: {
  stageRef: RefObject<HTMLDivElement | null>
  /** Just the canvas's own transform layer — spun/mirrored for the Rotate/Flip cue without touching the crop grid. */
  canvasPulseRef: RefObject<HTMLDivElement | null>
  geometry: Pick<ViewerGeometry, "viewRef" | "dispRef" | "zoomAround" | "toggleFit100">
  imageId: string
  gesturesEnabled: boolean
}): ViewerInput {
  const { stageRef, canvasPulseRef, geometry, imageId, gesturesEnabled } = opts
  const { viewRef, dispRef, zoomAround, toggleFit100 } = geometry

  const [spaceDown, setSpaceDown] = useState(false)
  const spaceRef = useRef(false)
  const [quickMenu, setQuickMenu] = useState<{ x: number; y: number } | null>(null)
  const [viewRotation, setViewRotation] = useState(0)
  const [rotateEaseBack, setRotateEaseBack] = useState(false)
  const viewRotationRef = useRef(0)
  const easeTimerRef = useRef(0)

  // ---- Keyboard: Space pans, Escape exits the active tool ---------------
  useEffect(() => {
    /**
     * Whether the key belongs to a text field.
     * @param t - The event target.
     * @returns True for inputs and editable content.
     */
    const isEditable = (t: EventTarget | null) =>
      t instanceof HTMLElement && (t.tagName === "INPUT" || t.tagName === "TEXTAREA" || t.isContentEditable)
    /**
     * Holding Space switches to panning.
     * @param e - The keyboard event.
     */
    const onKeyDown = (e: KeyboardEvent) => {
      if (isEditable(e.target)) return
      if (e.code === "Space") {
        e.preventDefault()
        if (!spaceRef.current) {
          spaceRef.current = true
          setSpaceDown(true)
        }
      } else if (e.key === "Escape") {
        // The crop overlay owns Escape (it reverts to its entry snapshot first).
        if (useEditorStore.getState().activeTool === "crop") return
        useEditorStore.getState().setActiveTool("none")
      }
    }
    /**
     * Releasing Space ends panning.
     * @param e - The keyboard event.
     */
    const onKeyUp = (e: KeyboardEvent) => {
      if (e.code === "Space") {
        spaceRef.current = false
        setSpaceDown(false)
      }
    }
    window.addEventListener("keydown", onKeyDown)
    window.addEventListener("keyup", onKeyUp)
    return () => {
      window.removeEventListener("keydown", onKeyDown)
      window.removeEventListener("keyup", onKeyUp)
    }
  }, [])

  // ---- View rotation ease-back -------------------------------------------
  // The twist is a peek gesture: on pointer release the wrapper eases back to
  // 0 over 200ms, then the transition is removed so pan/zoom stay immediate.
  useEffect(() => {
    /** Eases a rotate peek back to level. */
    const settle = () => {
      if (viewRotationRef.current === 0) return
      viewRotationRef.current = 0
      setRotateEaseBack(true)
      setViewRotation(0)
      window.clearTimeout(easeTimerRef.current)
      easeTimerRef.current = window.setTimeout(() => setRotateEaseBack(false), 220)
    }
    window.addEventListener("pointerup", settle)
    window.addEventListener("pointercancel", settle)
    return () => {
      window.removeEventListener("pointerup", settle)
      window.removeEventListener("pointercancel", settle)
      window.clearTimeout(easeTimerRef.current)
    }
  }, [])

  // ---- Rotate/Flip animation cue ------------------------------------------
  // geometry.rotate90/flipH/flipV commit instantly, so this plays a matching
  // spin/mirror on the canvas's own layer (not the crop grid, a sibling) to
  // cover what would otherwise be a jump cut. A rotate briefly scales down so
  // the swept bounding box never exceeds the stage's clipped bounds.
  useEffect(
    () =>
      onTransformPulse(kind => {
        const el = canvasPulseRef.current
        if (!el) return
        if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return
        const { dispW: w, dispH: h } = dispRef.current
        const shrink = w > 0 && h > 0 ? Math.min(w, h) / Math.max(w, h) : 1
        const keyframes: Keyframe[] =
          kind === "rotateRight"
            ? [{ transform: `rotate(-90deg) scale(${shrink})` }, { transform: "rotate(0deg) scale(1)" }]
            : kind === "rotateLeft"
              ? [{ transform: `rotate(90deg) scale(${shrink})` }, { transform: "rotate(0deg) scale(1)" }]
              : kind === "flipH"
                ? [{ transform: "scaleX(-1)" }, { transform: "scaleX(1)" }]
                : [{ transform: "scaleY(-1)" }, { transform: "scaleY(1)" }]
        el.getAnimations().forEach(a => a.cancel())
        el.animate(keyframes, { duration: 260, easing: "cubic-bezier(0.22, 1, 0.36, 1)" })
      }),
    [canvasPulseRef, dispRef]
  )

  // Close the quick menu when navigating to another image.
  useEffect(() => setQuickMenu(null), [imageId])

  // ---- Touch peek: holding a finger on the photo shows the original until release (phone stand-in for Compare) ----
  useEffect(() => {
    const stage = stageRef.current
    if (!stage || !gesturesEnabled) return
    let timer = 0
    let peeking = false
    let start = { x: 0, y: 0 }
    let touches = 0
    /** Cancels a pending long press and ends a before/after peek. */
    const end = () => {
      window.clearTimeout(timer)
      timer = 0
      if (peeking) {
        peeking = false
        useEditorStore.getState().setBeforeAfter(false)
      }
    }
    /**
     * Starts the hold-to-see-original timer for a single touch.
     * @param e - The pointer event.
     */
    const onDown = (e: PointerEvent) => {
      if (e.pointerType !== "touch") return
      touches++
      end()
      if (touches > 1 || useEditorStore.getState().activeTool !== "none") return
      start = { x: e.clientX, y: e.clientY }
      timer = window.setTimeout(() => {
        peeking = true
        useEditorStore.getState().setBeforeAfter(true)
      }, PEEK_DELAY_MS)
    }
    /**
     * Moving the finger cancels the hold.
     * @param e - The pointer event.
     */
    const onMove = (e: PointerEvent) => {
      if (e.pointerType === "touch" && Math.hypot(e.clientX - start.x, e.clientY - start.y) > PEEK_SLOP_PX) end()
    }
    /**
     * Lifting the finger ends the hold.
     * @param e - The pointer event.
     */
    const onUp = (e: PointerEvent) => {
      if (e.pointerType !== "touch") return
      touches = Math.max(0, touches - 1)
      end()
    }
    stage.addEventListener("pointerdown", onDown)
    stage.addEventListener("pointermove", onMove)
    window.addEventListener("pointerup", onUp)
    window.addEventListener("pointercancel", onUp)
    return () => {
      end()
      stage.removeEventListener("pointerdown", onDown)
      stage.removeEventListener("pointermove", onMove)
      window.removeEventListener("pointerup", onUp)
      window.removeEventListener("pointercancel", onUp)
    }
  }, [stageRef, gesturesEnabled])

  // ---- Gestures ----------------------------------------------------------
  useImageGestures(
    stageRef,
    {
      onDoubleTap: e => {
        const { activeTool: tool } = useEditorStore.getState()
        if (tool === "none") toggleFit100(e.clientX, e.clientY)
      },
      onPinch: (scale, center) => {
        zoomAround(viewRef.current.displayScale * scale, center.x, center.y)
      },
      onRotate: angleDeg => {
        if (useEditorStore.getState().activeTool !== "none") return
        setRotateEaseBack(false)
        viewRotationRef.current += angleDeg
        setViewRotation(viewRotationRef.current)
      },
      onPan: (dx, dy) => {
        const editor = useEditorStore.getState()
        const { displayScale: ds, fit: f } = viewRef.current
        const panAllowed = spaceRef.current || (editor.activeTool === "none" && ds > f * 1.001)
        if (panAllowed) {
          editor.setPan({ x: editor.pan.x + dx, y: editor.pan.y + dy })
        }
      },
      onSwipe: dir => {
        // Mobile Develop opens a single photo picked in Library; a swipe there
        // shouldn't jump to a different one (UID §8.2).
        if (!window.matchMedia(DESKTOP_QUERY).matches) return
        const editor = useEditorStore.getState()
        if (editor.zoom !== 0 || editor.activeTool !== "none") return
        if (dir === "left") navigateBy(1)
        else if (dir === "right") navigateBy(-1)
      }
    },
    gesturesEnabled
  )

  return {
    spaceDown,
    viewRotation,
    rotateEaseBack,
    quickMenu,
    closeQuickMenu: () => setQuickMenu(null),
    openQuickMenu: setQuickMenu
  }
}
