import { FINE_POINTER_QUERY } from "../constants/pointer.constants"

/**
 * Subscribes to changes of the pointer media query.
 * @param notify - Called when it changes.
 * @returns Stops listening.
 */
export function subscribeFinePointer(notify: () => void): () => void {
  const mq = window.matchMedia(FINE_POINTER_QUERY)
  mq.addEventListener("change", notify)
  return () => mq.removeEventListener("change", notify)
}
