/**
 * Pointer-events based gesture recognition for the image viewer (UID §9.1).
 * Supports mouse, touch and stylus. Pure hook — imports React only.
 */
import { useEffect, useRef } from "react"

/** Gesture thresholds (px, ms); also re-exported by the app config. */
export const GESTURE_CONFIG = {
  minSwipeDistance: 50,
  maxTapDuration: 300,
  maxTapMovement: 10,
  doubleTapDelay: 300,
  longPressDelay: 500,
  pinchThreshold: 0.1,
  rotationThreshold: 15
} as const

type SwipeDirection = "left" | "right" | "up" | "down"

interface GestureHandlers {
  onTap?: (e: PointerEvent) => void
  onDoubleTap?: (e: PointerEvent) => void
  onLongPress?: (e: PointerEvent) => void
  /** Incremental scale factor since the last pinch event, and the screen-space center. */
  onPinch?: (scale: number, center: { x: number; y: number }) => void
  /**
   * Incremental two-pointer twist in degrees since the last move event.
   * Only starts firing once the cumulative twist exceeds
   * GESTURE_CONFIG.rotationThreshold (the first call carries the accumulated
   * angle so the view catches up to the fingers).
   */
  onRotate?: (angleDeg: number) => void
  /** Incremental deltas (screen px) since the last move event. */
  onPan?: (dx: number, dy: number) => void
  onSwipe?: (dir: SwipeDirection) => void
}

/**
 * Attaches gesture recognition to an element. Single-pointer movement beyond
 * the tap threshold pans; two pointers pinch; quick releases become taps,
 * double-taps or swipes; a stationary hold fires a long-press.
 * @param ref - The element to listen on.
 * @param handlers - Callbacks for each gesture (read fresh on every event).
 * @param enabled - Whether the gestures are active.
 */
export function useImageGestures(
  ref: React.RefObject<HTMLElement | null>,
  handlers: GestureHandlers,
  enabled = true
): void {
  const handlersRef = useRef(handlers)
  handlersRef.current = handlers

  useEffect(() => {
    const el = ref.current
    if (!el || !enabled) return

    const pointers = new Map<number, { x: number; y: number }>()
    let startX = 0
    let startY = 0
    let startTime = 0
    let lastX = 0
    let lastY = 0
    let panning = false
    let pinching = false
    let suppressTap = false
    let lastDistance = 0
    let lastAngle = 0
    let rotationAccum = 0
    let rotating = false
    let lastTapTime = 0
    let longPressTimer = 0

    /** Cancels a pending long-press timer. */
    const clearLongPress = () => {
      if (longPressTimer) {
        window.clearTimeout(longPressTimer)
        longPressTimer = 0
      }
    }

    /**
     * Distance between the first two active pointers.
     * @returns The distance in CSS pixels.
     */
    const twoPointerDistance = () => {
      const pts = [...pointers.values()]
      return Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y)
    }

    /**
     * Midpoint of the first two active pointers.
     * @returns The centre in client coordinates.
     */
    const twoPointerCenter = () => {
      const pts = [...pointers.values()]
      return { x: (pts[0].x + pts[1].x) / 2, y: (pts[0].y + pts[1].y) / 2 }
    }

    /**
     * Angle of the line through the first two active pointers.
     * @returns The angle in degrees.
     */
    const twoPointerAngle = () => {
      const pts = [...pointers.values()]
      return (Math.atan2(pts[1].y - pts[0].y, pts[1].x - pts[0].x) * 180) / Math.PI
    }

    /** Removes the window-level move/up/cancel listeners. */
    const detachWindow = () => {
      window.removeEventListener("pointermove", onPointerMove)
      window.removeEventListener("pointerup", onPointerUp)
      window.removeEventListener("pointercancel", onPointerCancel)
    }

    /**
     * Tracks a pointer move: pinch and rotate with two pointers, pan with one once past the tap threshold.
     * @param e - The pointer event.
     */
    const onPointerMove = (e: PointerEvent) => {
      if (!pointers.has(e.pointerId)) return
      pointers.set(e.pointerId, { x: e.clientX, y: e.clientY })

      if (pinching && pointers.size >= 2) {
        const d = twoPointerDistance()
        if (lastDistance > 0 && d > 0) {
          const ratio = d / lastDistance
          if (ratio !== 1) handlersRef.current.onPinch?.(ratio, twoPointerCenter())
        }
        lastDistance = d

        if (handlersRef.current.onRotate) {
          const angle = twoPointerAngle()
          let delta = angle - lastAngle
          if (delta > 180) delta -= 360
          else if (delta < -180) delta += 360
          lastAngle = angle
          if (rotating) {
            if (delta !== 0) handlersRef.current.onRotate(delta)
          } else {
            rotationAccum += delta
            if (Math.abs(rotationAccum) > GESTURE_CONFIG.rotationThreshold) {
              rotating = true
              handlersRef.current.onRotate(rotationAccum)
            }
          }
        }
        return
      }

      if (pointers.size === 1) {
        const totalDx = e.clientX - startX
        const totalDy = e.clientY - startY
        if (!panning && Math.hypot(totalDx, totalDy) > GESTURE_CONFIG.maxTapMovement) {
          panning = true
          clearLongPress()
        }
        if (panning) {
          handlersRef.current.onPan?.(e.clientX - lastX, e.clientY - lastY)
        }
        lastX = e.clientX
        lastY = e.clientY
      }
    }

    /**
     * Ends a pointer: finishes a pinch or pan, or classifies the release as a tap, double-tap or swipe.
     * @param e - The pointer event.
     * @param cancelled - True when the browser cancelled the pointer (no tap or swipe then).
     */
    const endPointer = (e: PointerEvent, cancelled: boolean) => {
      if (!pointers.has(e.pointerId)) return
      pointers.delete(e.pointerId)

      if (pinching) {
        if (pointers.size < 2) {
          pinching = false
          rotating = false
          rotationAccum = 0
          suppressTap = true // a pinch never becomes a tap/swipe
        }
        if (pointers.size === 1) {
          const remaining = [...pointers.values()][0]
          lastX = remaining.x
          lastY = remaining.y
        }
      } else if (pointers.size === 0 && !cancelled) {
        clearLongPress()
        const dt = e.timeStamp - startTime
        const totalDx = e.clientX - startX
        const totalDy = e.clientY - startY
        const dist = Math.hypot(totalDx, totalDy)

        if (
          !suppressTap &&
          !panning &&
          dt < GESTURE_CONFIG.maxTapDuration &&
          dist < GESTURE_CONFIG.maxTapMovement
        ) {
          if (lastTapTime > 0 && e.timeStamp - lastTapTime < GESTURE_CONFIG.doubleTapDelay) {
            lastTapTime = 0
            handlersRef.current.onDoubleTap?.(e)
          } else {
            lastTapTime = e.timeStamp
            handlersRef.current.onTap?.(e)
          }
        } else if (!suppressTap && panning && dt < GESTURE_CONFIG.maxTapDuration) {
          if (Math.abs(totalDx) > GESTURE_CONFIG.minSwipeDistance && Math.abs(totalDx) > Math.abs(totalDy)) {
            handlersRef.current.onSwipe?.(totalDx > 0 ? "right" : "left")
          } else if (Math.abs(totalDy) > GESTURE_CONFIG.minSwipeDistance) {
            handlersRef.current.onSwipe?.(totalDy > 0 ? "down" : "up")
          }
        }
      }

      if (pointers.size === 0) {
        clearLongPress()
        panning = false
        pinching = false
        suppressTap = false
        detachWindow()
      }
    }

    /**
     * Ends a pointer that was released.
     * @param e - The pointer event.
     * @returns Nothing.
     */
    const onPointerUp = (e: PointerEvent) => endPointer(e, false)
    /**
     * Ends a pointer the browser cancelled.
     * @param e - The pointer event.
     * @returns Nothing.
     */
    const onPointerCancel = (e: PointerEvent) => endPointer(e, true)

    /**
     * Starts tracking a pointer; a second pointer starts a pinch, a lone one arms the long-press timer.
     * @param e - The pointer event.
     */
    const onPointerDown = (e: PointerEvent) => {
      pointers.set(e.pointerId, { x: e.clientX, y: e.clientY })

      if (pointers.size === 1) {
        startX = lastX = e.clientX
        startY = lastY = e.clientY
        startTime = e.timeStamp
        panning = false
        pinching = false
        suppressTap = false
        clearLongPress()
        longPressTimer = window.setTimeout(() => {
          longPressTimer = 0
          suppressTap = true
          handlersRef.current.onLongPress?.(e)
        }, GESTURE_CONFIG.longPressDelay)
        window.addEventListener("pointermove", onPointerMove)
        window.addEventListener("pointerup", onPointerUp)
        window.addEventListener("pointercancel", onPointerCancel)
      } else if (pointers.size === 2) {
        clearLongPress()
        pinching = true
        panning = false
        lastDistance = twoPointerDistance()
        lastAngle = twoPointerAngle()
        rotationAccum = 0
        rotating = false
      }
    }

    el.addEventListener("pointerdown", onPointerDown)
    return () => {
      el.removeEventListener("pointerdown", onPointerDown)
      detachWindow()
      clearLongPress()
      pointers.clear()
    }
  }, [ref, enabled])
}
