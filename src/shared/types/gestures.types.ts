export type SwipeDirection = "left" | "right" | "up" | "down"

export interface GestureHandlers {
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
