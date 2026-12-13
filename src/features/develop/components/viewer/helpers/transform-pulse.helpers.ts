import type { TransformPulseKind } from "@/features/develop/components/viewer/types/transform-pulse.types"
import { EVENT_NAME } from "@/features/develop/components/viewer/constants/transform-pulse.constants"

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
