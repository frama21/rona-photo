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
