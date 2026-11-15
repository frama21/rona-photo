import type { FieldAddonProps } from "./field-addons.types"

export interface NumberFieldProps extends FieldAddonProps {
  value: number
  min: number
  max: number
  step: number
  decimals?: number
  /** Shows a "+" before a positive value (bipolar adjustments). */
  signed?: boolean
  disabled?: boolean
  className?: string
  id?: string
  "aria-label"?: string
  onValueChange?: (value: number) => void
  /** Once per edit that changed the value: on Enter or blur. */
  onValueCommit?: (value: number) => void
  onScrubChange?: (scrubbing: boolean) => void
}
