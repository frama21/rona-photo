import { useCallback, useEffect, useRef } from "react"

/**
 * Turns a drag's start and end into one balanced `onBegin` / `onEnd` pair: a repeated `true` or `false` is ignored, and
 * an unmount mid-drag calls `onEnd`, so a counter driven by it can never stay raised.
 * @param onBegin - Called when a drag starts (stable, e.g. a store action).
 * @param onEnd - Called when it ends, is cancelled or the component unmounts mid-drag (stable).
 * @returns `scrub(true)` when a drag starts, `scrub(false)` when it ends.
 */
export function useScrubPair(onBegin: () => void, onEnd: () => void): (scrubbing: boolean) => void {
  const active = useRef(false)
  const scrub = useCallback(
    (scrubbing: boolean): void => {
      if (active.current === scrubbing) return
      active.current = scrubbing
      if (scrubbing) onBegin()
      else onEnd()
    },
    [onBegin, onEnd]
  )
  useEffect(() => () => scrub(false), [scrub])
  return scrub
}
