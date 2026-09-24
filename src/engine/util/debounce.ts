export interface Debounced<Args extends unknown[]> {
  (...args: Args): void
  cancel: () => void
  flush: () => void
}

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

/**
 * Calls `fn` at most once per `interval` ms, with a trailing call carrying the latest arguments.
 * @param fn - The function to throttle.
 * @param interval - Minimum time between calls in ms.
 * @returns The throttled function.
 */
export function throttle<Args extends unknown[]>(
  fn: (...args: Args) => void,
  interval: number
): (...args: Args) => void {
  let last = 0
  let trailing: ReturnType<typeof setTimeout> | null = null
  return (...args: Args) => {
    const now = performance.now()
    const remaining = interval - (now - last)
    if (remaining <= 0) {
      last = now
      fn(...args)
    } else {
      if (trailing) clearTimeout(trailing)
      trailing = setTimeout(() => {
        last = performance.now()
        trailing = null
        fn(...args)
      }, remaining)
    }
  }
}
