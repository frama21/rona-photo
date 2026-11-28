export interface SwatchOption {
  value: string
  /** Accessible name. */
  label: string
  /** CSS colour of the dot; absent for the "no color" swatch. */
  color?: string
}

export interface SwatchPickerProps {
  /** The group's name (`aria-label`). */
  label: string
  /** Swatches in order; the one without a `color` is drawn as "no color" (slashed). */
  options: readonly SwatchOption[]
  value: string
  onChange: (value: string) => void
  disabled?: boolean
}
