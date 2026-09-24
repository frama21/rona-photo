/**
 * Left-edge swipe detection (UID §8.4): a touch starting within `edgeWidth`
 * px of the left viewport edge that travels more than `minDistance` px
 * rightward (and mostly horizontally) fires the callback once per touch.
 * Pure React + DOM hook — no store imports; callers decide what to open.
 */
import { useEffect, useRef } from "react"

export interface EdgeSwipeOptions {
  /** Activation zone width from the left edge, in px (default 16). */
  edgeWidth?: number
  /** Rightward travel required to trigger, in px (default 50). */
  minDistance?: number
  /** Set false to detach all listeners (default true). */
  enabled?: boolean
}

/**
 * Calls `onEdgeSwipe` when a touch starts at the left screen edge and moves right far enough (opens the catalog drawer).
 * @param onEdgeSwipe - Called once per qualifying swipe.
 * @param options - Edge width, minimum distance, and whether it is enabled.
 */
export function useEdgeSwipe(onEdgeSwipe: () => void, options: EdgeSwipeOptions = {}): void {
  const { edgeWidth = 16, minDistance = 50, enabled = true } = options
  const callbackRef = useRef(onEdgeSwipe)
  callbackRef.current = onEdgeSwipe

  useEffect(() => {
    if (!enabled) return

    let tracking = false
    let startX = 0
    let startY = 0

    /**
     * Starts tracking a single touch that begins at the edge.
     * @param e - The touch event.
     */
    const onTouchStart = (e: TouchEvent) => {
      if (e.touches.length !== 1) {
        tracking = false
        return
      }
      const t = e.touches[0]
      tracking = t.clientX <= edgeWidth
      startX = t.clientX
      startY = t.clientY
    }

    /**
     * Fires the callback once the touch has moved right far enough, mostly horizontally.
     * @param e - The touch event.
     */
    const onTouchMove = (e: TouchEvent) => {
      if (!tracking) return
      const t = e.touches[0]
      const dx = t.clientX - startX
      const dy = t.clientY - startY
      if (dx > minDistance && dx > Math.abs(dy)) {
        tracking = false // fire at most once per touch
        callbackRef.current()
      }
    }

    /** Stops tracking the touch. */
    const onTouchEnd = () => {
      tracking = false
    }

    window.addEventListener("touchstart", onTouchStart, { passive: true })
    window.addEventListener("touchmove", onTouchMove, { passive: true })
    window.addEventListener("touchend", onTouchEnd, { passive: true })
    window.addEventListener("touchcancel", onTouchEnd, { passive: true })
    return () => {
      window.removeEventListener("touchstart", onTouchStart)
      window.removeEventListener("touchmove", onTouchMove)
      window.removeEventListener("touchend", onTouchEnd)
      window.removeEventListener("touchcancel", onTouchEnd)
    }
  }, [edgeWidth, minDistance, enabled])
}
