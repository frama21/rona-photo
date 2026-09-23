/**
 * Pure interaction model of an adjustment slider (SRS-CTL-001…004, 006): no React, no DOM.
 *
 * A gesture (pointer drag, key presses, or typing) emits `live` values while it runs and exactly one `commit` when it
 * ends with a value different from where it started; Escape cancels and restores the pre-gesture value with no commit.
 * The commit always carries the last live value (the v1.3.0 stale-value defect), every value is clamped to the
 * parameter range, and non-finite input is rejected.
 */

export interface SliderRange {
  min: number
  max: number
  step: number
}

export type Gesture = "idle" | "drag" | "edit"

export interface SliderState {
  /** Value at the start of the current gesture / after the last commit — what Escape restores. */
  committed: number
  live: number
  gesture: Gesture
}

export type SliderEvent =
  | { type: "drag-start"; value: number }
  | { type: "drag-move"; value: number }
  | { type: "drag-end" }
  /** A non-pointer change: a key step or typed text. Ends with `settle`. */
  | { type: "change"; value: number }
  /** Key release, blur or Enter after a `change`. */
  | { type: "settle" }
  | { type: "cancel" }
  /** The controlled value changed from outside (undo, reset, another control): adopted when no gesture runs. */
  | { type: "external"; value: number }

export interface SliderEffects {
  live?: number
  commit?: number
}

/** Decimal places needed to represent `step` exactly (0.01 → 2), so rounding does not leave 0.30000000000000004. */
function stepDecimals(step: number): number {
  const s = String(step)
  const dot = s.indexOf(".")
  return dot < 0 ? 0 : s.length - dot - 1
}

/** Clamps `value` into the range and snaps it to the step grid; null for NaN/±Infinity (SRS-CTL-003). */
export function snap(value: number, { min, max, step }: SliderRange): number | null {
  if (typeof value !== "number" || !Number.isFinite(value)) return null
  const clamped = Math.min(max, Math.max(min, value))
  if (!(step > 0)) return clamped
  const steps = Math.round((clamped - min) / step)
  const snapped = Number((min + steps * step).toFixed(stepDecimals(step)))
  return Math.min(max, Math.max(min, snapped))
}

/** Value for a pointer at `fraction` (0…1) along the track. */
export function fractionToValue(fraction: number, range: SliderRange): number | null {
  if (!Number.isFinite(fraction)) return null
  return snap(range.min + Math.min(1, Math.max(0, fraction)) * (range.max - range.min), range)
}

export function valueToFraction(value: number, { min, max }: SliderRange): number {
  return max > min ? Math.min(1, Math.max(0, (value - min) / (max - min))) : 0
}

/** New value for a key press per SRS-CTL-004, or null when the key is not a slider key. */
export function valueForKey(key: string, shift: boolean, current: number, range: SliderRange): number | null {
  const step = shift ? range.step * 10 : range.step
  switch (key) {
    case "ArrowLeft":
    case "ArrowDown":
      return snap(current - step, range)
    case "ArrowRight":
    case "ArrowUp":
      return snap(current + step, range)
    case "PageDown":
      return snap(current - range.step * 10, range)
    case "PageUp":
      return snap(current + range.step * 10, range)
    case "Home":
      return snap(range.min, range)
    case "End":
      return snap(range.max, range)
    default:
      return null
  }
}

export function initialState(value: number): SliderState {
  return { committed: value, live: value, gesture: "idle" }
}

const NONE: SliderEffects = {}

function ending(state: SliderState): [SliderState, SliderEffects] {
  const next: SliderState = { ...state, gesture: "idle", committed: state.live }
  return [next, state.live !== state.committed ? { commit: state.live } : NONE]
}

export function reduce(state: SliderState, event: SliderEvent, range: SliderRange): [SliderState, SliderEffects] {
  switch (event.type) {
    case "drag-start":
    case "drag-move":
    case "change": {
      const value = snap(event.value, range)
      if (value === null) return [state, NONE]
      // A pointer drag owns the gesture: key or text changes are ignored until it ends.
      if (state.gesture === "drag" && event.type === "change") return [state, NONE]
      if (state.gesture === "edit" && event.type !== "change") return [state, NONE]
      if (event.type === "drag-move" && state.gesture !== "drag") return [state, NONE]
      const gesture: Gesture = event.type === "change" ? "edit" : "drag"
      // The value to restore on Escape is the one before the gesture began.
      const committed = state.gesture === "idle" ? state.live : state.committed
      return [{ committed, live: value, gesture }, value !== state.live ? { live: value } : NONE]
    }
    case "drag-end":
      return state.gesture === "drag" ? ending(state) : [state, NONE]
    case "settle":
      return state.gesture === "edit" ? ending(state) : [state, NONE]
    case "cancel": {
      if (state.gesture === "idle") return [state, NONE]
      const restored: SliderState = { committed: state.committed, live: state.committed, gesture: "idle" }
      return [restored, state.live !== state.committed ? { live: state.committed } : NONE]
    }
    case "external": {
      if (state.gesture !== "idle") return [state, NONE]
      const value = snap(event.value, range) ?? state.live
      return [{ committed: value, live: value, gesture: "idle" }, NONE]
    }
  }
}
