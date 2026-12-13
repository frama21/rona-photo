import type { ConnectionHints } from "@/shared/types/device.types"
import { isSlowDevice } from "./device.helpers"

/**
 * Whether guessing ahead (fetching chunks nobody asked for yet) is acceptable: not on Data Saver, not on a low-end device.
 * A user's own intent (hover, focus) is not guessing and skips this check.
 * @param nav - The navigator (injectable for tests).
 * @returns True when idle prefetching is fine.
 */
export function canPrefetch(nav: Navigator & ConnectionHints = navigator): boolean {
  return !nav.connection?.saveData && !isSlowDevice()
}

/**
 * Runs `fn` when the browser is idle (or after `timeout` ms at the latest).
 * @param fn - The work.
 * @param timeout - The latest delay in ms.
 * @returns A function that cancels it.
 */
export function whenIdle(fn: () => void, timeout = 2000): () => void {
  if (typeof requestIdleCallback === "function") {
    const id = requestIdleCallback(fn, { timeout })
    return () => cancelIdleCallback(id)
  }
  const id = setTimeout(fn, 200)
  return () => clearTimeout(id)
}
