import type { SwipeDirection } from "@/shared/types/gestures.types"
import { GESTURE_CONFIG } from "@/shared/constants/gestures.constants"

/**
 * Wraps an angle difference into -180…180 degrees.
 * @param delta - The raw difference in degrees.
 * @returns The wrapped difference.
 */
export function wrapDegrees(delta: number): number {
  if (delta > 180) return delta - 360
  if (delta < -180) return delta + 360
  return delta
}

/**
 * The swipe direction of a quick pan, or null when it moved too little.
 * @param dx - Total horizontal movement.
 * @param dy - Total vertical movement.
 * @returns The direction, or null.
 */
export function swipeDirection(dx: number, dy: number): SwipeDirection | null {
  if (Math.abs(dx) > GESTURE_CONFIG.minSwipeDistance && Math.abs(dx) > Math.abs(dy))
    return dx > 0 ? "right" : "left"
  if (Math.abs(dy) > GESTURE_CONFIG.minSwipeDistance) return dy > 0 ? "down" : "up"
  return null
}
