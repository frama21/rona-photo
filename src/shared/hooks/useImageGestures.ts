import type { GestureHandlers } from "@/shared/types/gestures.types"
import { useRef, useEffect } from "react"
import { GESTURE_CONFIG } from "@/shared/constants/gestures.constants"
import { swipeDirection, wrapDegrees } from "@/shared/helpers/image-gestures.helpers"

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

    /** Two-pointer move: pinch by the distance ratio, rotate once past the rotation threshold. */
    const pinchMove = () => {
      const d = twoPointerDistance()
      if (lastDistance > 0 && d > 0) {
        const ratio = d / lastDistance
        if (ratio !== 1) handlersRef.current.onPinch?.(ratio, twoPointerCenter())
      }
      lastDistance = d

      const onRotate = handlersRef.current.onRotate
      if (!onRotate) return
      const angle = twoPointerAngle()
      const delta = wrapDegrees(angle - lastAngle)
      lastAngle = angle
      if (rotating) {
        if (delta !== 0) onRotate(delta)
        return
      }
      rotationAccum += delta
      if (Math.abs(rotationAccum) > GESTURE_CONFIG.rotationThreshold) {
        rotating = true
        onRotate(rotationAccum)
      }
    }

    /**
     * One-pointer move: pans once the pointer leaves the tap threshold.
     * @param e - The pointer event.
     */
    const panMove = (e: PointerEvent) => {
      if (!panning && Math.hypot(e.clientX - startX, e.clientY - startY) > GESTURE_CONFIG.maxTapMovement) {
        panning = true
        clearLongPress()
      }
      if (panning) {
        handlersRef.current.onPan?.(e.clientX - lastX, e.clientY - lastY)
      }
      lastX = e.clientX
      lastY = e.clientY
    }

    /**
     * Tracks a pointer move: pinch and rotate with two pointers, pan with one once past the tap threshold.
     * @param e - The pointer event.
     */
    const onPointerMove = (e: PointerEvent) => {
      if (!pointers.has(e.pointerId)) return
      pointers.set(e.pointerId, { x: e.clientX, y: e.clientY })
      if (pinching && pointers.size >= 2) pinchMove()
      else if (pointers.size === 1) panMove(e)
    }

    /** A pointer of a pinch lifted: the pinch ends below two pointers, and a remaining pointer re-anchors the pan. */
    const endPinchPointer = () => {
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
    }

    /**
     * Classifies the last pointer's release as a tap, double-tap or swipe.
     * @param e - The pointer event.
     */
    const classifyRelease = (e: PointerEvent) => {
      clearLongPress()
      if (suppressTap) return
      const dt = e.timeStamp - startTime
      if (dt >= GESTURE_CONFIG.maxTapDuration) return
      const totalDx = e.clientX - startX
      const totalDy = e.clientY - startY
      if (panning) {
        const direction = swipeDirection(totalDx, totalDy)
        if (direction) handlersRef.current.onSwipe?.(direction)
        return
      }
      if (Math.hypot(totalDx, totalDy) >= GESTURE_CONFIG.maxTapMovement) return
      if (lastTapTime > 0 && e.timeStamp - lastTapTime < GESTURE_CONFIG.doubleTapDelay) {
        lastTapTime = 0
        handlersRef.current.onDoubleTap?.(e)
      } else {
        lastTapTime = e.timeStamp
        handlersRef.current.onTap?.(e)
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

      if (pinching) endPinchPointer()
      else if (pointers.size === 0 && !cancelled) classifyRelease(e)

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
