import type { Debounced } from "@/shared/types"

/**
 * Delays calls until `delay` ms have passed without another call; only the last arguments are used.
 * @param fn - The function to debounce.
 * @param delay - Quiet time in ms.
 * @returns The debounced function, with `cancel` and `flush`.
 */
export function debounce<Args extends unknown[]>(fn: (...args: Args) => void, delay: number): Debounced<Args> {
  let timeout: ReturnType<typeof setTimeout> | null = null
  let lastArgs: Args | null = null

  /**
   * Records the arguments and restarts the timer.
   * @param args - Arguments for the eventual call.
   */
  const debounced = (...args: Args) => {
    lastArgs = args
    if (timeout) clearTimeout(timeout)
    timeout = setTimeout(() => {
      timeout = null
      if (lastArgs) fn(...lastArgs)
    }, delay)
  }
  debounced.cancel = () => {
    if (timeout) clearTimeout(timeout)
    timeout = null
    lastArgs = null
  }
  debounced.flush = () => {
    if (timeout) {
      clearTimeout(timeout)
      timeout = null
      if (lastArgs) fn(...lastArgs)
    }
  }
  return debounced
}
