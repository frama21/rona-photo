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
