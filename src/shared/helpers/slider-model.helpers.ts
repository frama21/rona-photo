import type {
  SliderRange,
  Gesture,
  SliderState,
  SliderEvent,
  SliderEffects
} from "@/shared/types/slider-model.types"
import { NONE } from "@/shared/constants/slider-model.constants"

/**
 * Decimal places needed to represent `step` exactly (0.01 → 2), so rounding does not leave 0.30000000000000004.
 * @param step - The slider step.
 * @returns The number of decimals.
 */
function stepDecimals(step: number): number {
  const s = String(step)
  const dot = s.indexOf(".")
  return dot < 0 ? 0 : s.length - dot - 1
}

/**
 * Clamps `value` into the range and snaps it to the step grid; null for NaN/±Infinity (SRS-CTL-003).
 * @param value - The requested value.
 * @returns The snapped value, or null for a non-finite input.
 */
export function snap(value: number, { min, max, step }: SliderRange): number | null {
  if (typeof value !== "number" || !Number.isFinite(value)) return null
  const clamped = Math.min(max, Math.max(min, value))
  if (step <= 0 || Number.isNaN(step)) return clamped
  const steps = Math.round((clamped - min) / step)
  const snapped = Number((min + steps * step).toFixed(stepDecimals(step)))
  return Math.min(max, Math.max(min, snapped))
}

/**
 * Value for a pointer at `fraction` (0…1) along the track.
 * @param fraction - Pointer position along the track, 0-1.
 * @param range - The slider's min, max and step.
 * @returns The snapped value, or null for a non-finite input.
 */
export function fractionToValue(fraction: number, range: SliderRange): number | null {
  if (!Number.isFinite(fraction)) return null
  return snap(range.min + Math.min(1, Math.max(0, fraction)) * (range.max - range.min), range)
}

/**
 * Position of a value along the track.
 * @param value - The slider value.
 * @returns The fraction, 0-1.
 */
export function valueToFraction(value: number, { min, max }: SliderRange): number {
  return max > min ? Math.min(1, Math.max(0, (value - min) / (max - min))) : 0
}

/**
 * New value for a key press per SRS-CTL-004, or null when the key is not a slider key.
 * @param key - The KeyboardEvent key.
 * @param shift - Whether Shift is held (10× step).
 * @param current - The current value.
 * @param range - The slider's min, max and step.
 * @returns The new value, or null.
 */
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

/**
 * The idle state for a slider showing `value`.
 * @param value - The committed value.
 * @returns The initial state.
 */
export function initialState(value: number): SliderState {
  return { committed: value, live: value, gesture: "idle" }
}

/**
 * Ends a gesture: the live value becomes committed, with a commit effect when it changed.
 * @param state - The current state.
 * @returns The next state and its effects.
 */
function ending(state: SliderState): [SliderState, SliderEffects] {
  const next: SliderState = { ...state, gesture: "idle", committed: state.live }
  return [next, state.live !== state.committed ? { commit: state.live } : NONE]
}

/**
 * A drag or typed/key change moves the live value, unless another gesture owns the slider.
 * @param state - The current state.
 * @param event - The drag-start, drag-move or change event.
 * @param range - The slider's min, max and step.
 * @returns The next state and its effects.
 */
function moving(
  state: SliderState,
  event: Extract<SliderEvent, { type: "drag-start" | "drag-move" | "change" }>,
  range: SliderRange
): [SliderState, SliderEffects] {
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

/**
 * Escape: restore the value from before the gesture and go idle.
 * @param state - The current state.
 * @returns The next state and its effects.
 */
function cancelling(state: SliderState): [SliderState, SliderEffects] {
  if (state.gesture === "idle") return [state, NONE]
  const restored: SliderState = { committed: state.committed, live: state.committed, gesture: "idle" }
  return [restored, state.live !== state.committed ? { live: state.committed } : NONE]
}

/**
 * The slider state machine: drag, typing and keys update the live value; releasing or committing records it (SRS-CTL-003/004).
 * @param state - The current state.
 * @param event - What happened.
 * @param range - The slider's min, max and step.
 * @returns The next state and the effects to run (change, commit, scrub).
 */
export function reduce(state: SliderState, event: SliderEvent, range: SliderRange): [SliderState, SliderEffects] {
  switch (event.type) {
    case "drag-start":
    case "drag-move":
    case "change":
      return moving(state, event, range)
    case "drag-end":
      return state.gesture === "drag" ? ending(state) : [state, NONE]
    case "settle":
      return state.gesture === "edit" ? ending(state) : [state, NONE]
    case "cancel":
      return cancelling(state)
    case "external": {
      if (state.gesture !== "idle") return [state, NONE]
      const value = snap(event.value, range) ?? state.live
      return [{ committed: value, live: value, gesture: "idle" }, NONE]
    }
  }
}
