export interface Debounced<Args extends unknown[]> {
  (...args: Args): void
  cancel: () => void
  flush: () => void
}

export function debounce<Args extends unknown[]>(fn: (...args: Args) => void, delay: number): Debounced<Args> {
  let timeout: ReturnType<typeof setTimeout> | null = null
  let lastArgs: Args | null = null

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
