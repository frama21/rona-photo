/**
 * React binding of the slider model (SRS-CTL-001, 002, 006, 009): owns the gesture state, coalesces live values to one
 * per animation frame, and guarantees the commit carries the last live value by flushing before it. Used by Slider and
 * NumberField so every numeric control behaves the same.
 */
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react"
import {
  initialState,
  reduce,
  type SliderEvent,
  type SliderRange,
  type SliderState
} from "@/shared/helpers/slider-model.helper"

interface GestureHandlers {
  /** A live value (drag, key step or typing); coalesced to at most one call per animation frame. */
  onLive?: (value: number) => void
  /** Exactly once per gesture that changed the value; always the last live value. */
  onCommit?: (value: number) => void
  /** true when a gesture starts, false when it commits or is cancelled — a guaranteed pair. */
  onScrub?: (scrubbing: boolean) => void
}

/**
 * Drives a slider from the pure slider model: live updates are batched per frame, commits and scrub state go to the handlers.
 * @param current - The value from the store.
 * @param range - The slider's min, max and step.
 * @param handlers - Callbacks for change, commit and scrub.
 * @returns The value to show, a dispatcher for slider events, and a getter for the current gesture.
 */
export function useSliderGesture(current: number, range: SliderRange, handlers: GestureHandlers) {
  const stateRef = useRef<SliderState>(initialState(current))
  const [shown, setShown] = useState(current)
  const handlersRef = useRef(handlers)
  const rangeRef = useRef(range)
  const pending = useRef<{ value: number } | null>(null)
  const frame = useRef(0)

  useLayoutEffect(() => {
    handlersRef.current = handlers
    rangeRef.current = range
  })

  const flush = useCallback(() => {
    cancelAnimationFrame(frame.current)
    frame.current = 0
    const p = pending.current
    pending.current = null
    if (p) handlersRef.current.onLive?.(p.value)
  }, [])

  const dispatch = useCallback(
    (event: SliderEvent) => {
      const before = stateRef.current
      const [next, fx] = reduce(before, event, rangeRef.current)
      stateRef.current = next
      if (fx.live !== undefined) {
        setShown(fx.live)
        if (event.type === "cancel") {
          // A restore must not wait a frame, and it supersedes any live value still queued.
          pending.current = null
          cancelAnimationFrame(frame.current)
          frame.current = 0
          handlersRef.current.onLive?.(fx.live)
        } else {
          pending.current = { value: fx.live }
          if (!frame.current) {
            frame.current = requestAnimationFrame(() => {
              frame.current = 0
              flush()
            })
          }
        }
      }
      if (fx.commit !== undefined) {
        flush() // the commit must see the last live value already applied
        handlersRef.current.onCommit?.(fx.commit)
      }
      if (before.gesture === "idle" && next.gesture !== "idle") handlersRef.current.onScrub?.(true)
      if (before.gesture !== "idle" && next.gesture === "idle") handlersRef.current.onScrub?.(false)
    },
    [flush]
  )

  // Adopt values that changed from outside (undo, reset, another control) when no gesture is running.
  useEffect(() => {
    dispatch({ type: "external", value: current })
    if (stateRef.current.gesture === "idle") setShown(current)
  }, [current, dispatch])

  useEffect(
    () => () => {
      cancelAnimationFrame(frame.current)
      // An unmount mid-gesture must not leave the "scrubbing" flag (e.g. the hidden mask overlay) stuck on.
      if (stateRef.current.gesture !== "idle") handlersRef.current.onScrub?.(false)
    },
    []
  )

  return { value: shown, dispatch, gesture: () => stateRef.current.gesture }
}
