/** Slider metadata for building panels, history labels, and reset logic. */
export interface ParamMeta {
  label: string
  min: number
  max: number
  step: number
  decimals: number
  defaultValue: number
  /** Shown after the value for assistive tech, e.g. "EV" (SRS-CTL-007). */
  unit?: string
}
