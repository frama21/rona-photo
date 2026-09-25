export interface SliderProps {
  /** One-element array, the v1.x shape. */
  value?: number[]
  defaultValue?: number[]
  min?: number
  max?: number
  step?: number
  disabled?: boolean
  className?: string
  /** Extra classes for the track (e.g. `bg-transparent` when a gradient is painted behind it). */
  trackClassName?: string
  /**
   * Neutral value the fill grows from (bipolar sliders, e.g. 0 on −100…100), with a tick marking it. Omitted, the fill
   * starts at the left edge.
   */
  origin?: number
  /** Draw the accent fill (default). Off for tracks that already carry meaning, e.g. a temp/tint gradient. */
  fill?: boolean
  id?: string
  "aria-label"?: string
  "aria-labelledby"?: string
  /** Human text for assistive tech, e.g. "+0.5 EV" (SRS-CTL-007). Defaults to the number. */
  valueText?: (value: number) => string
  /** Live values while dragging or stepping (coalesced to one per frame). */
  onValueChange?: (value: number[]) => void
  /** Exactly one call per gesture that changed the value, with the last live value. */
  onValueCommit?: (value: number[]) => void
  /** true when a gesture starts, false when it ends or is cancelled. */
  onScrubChange?: (scrubbing: boolean) => void
}
