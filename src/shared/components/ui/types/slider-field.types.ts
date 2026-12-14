import * as React from "react"

export interface SliderFieldProps {
  label: string
  /** The value readout or editable field, shown at the right of the label row. */
  value: React.ReactNode
  /** The slider itself (full width, below the label row). */
  children: React.ReactNode
  /** Optional marker before the label (e.g. an HSL colour swatch). */
  leading?: React.ReactNode
  /** Whether the value differs from its default — shows the reset button. */
  modified?: boolean
  /** Resets to default on a double-click anywhere in the field; with `resetLabel` it also gets a small reset button. */
  onReset?: () => void
  resetLabel?: string
  /** Extra layout on the label, e.g. a hint tooltip wrapper. */
  labelNode?: React.ReactNode
  className?: string
}
