/**
 * One-shot animation cue for the Crop panel's Rotate/Flip buttons. The actual
 * edit (geometry.rotate90 / flipH / flipV) commits instantly, so the viewer
 * plays a matching spin/mirror on the canvas to cover what would otherwise be
 * a jump cut. This is a transient UI cue, not app state, so it travels as a
 * DOM event rather than through the store (which would persist it).
 */
export type TransformPulseKind = "rotateLeft" | "rotateRight" | "flipH" | "flipV"

const EVENT_NAME = "lumen:transform-pulse"

/**
 * Announces a rotate or flip so the viewer can play its spin or mirror animation.
 * @param kind - The transform.
 */
export function dispatchTransformPulse(kind: TransformPulseKind): void {
  window.dispatchEvent(new CustomEvent<TransformPulseKind>(EVENT_NAME, { detail: kind }))
}

/**
 * Subscribes to pulses; returns an unsubscribe function.
 * @param handler - Called with each transform.
 * @returns The unsubscribe function.
 */
export function onTransformPulse(handler: (kind: TransformPulseKind) => void): () => void {
  /**
   * Forwards a pulse event to the handler.
   * @param e - The event.
   */
  const listener = (e: Event): void => {
    const detail = (e as CustomEvent<TransformPulseKind>).detail
    if (detail) handler(detail)
  }
  window.addEventListener(EVENT_NAME, listener)
  return () => window.removeEventListener(EVENT_NAME, listener)
}
