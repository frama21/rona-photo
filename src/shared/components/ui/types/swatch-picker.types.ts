interface SwatchOption {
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
  /**
   * A last cell with a rainbow ring that opens the colour picker in a popover. A chosen custom colour is any canonical
   * hex `value` that is not one of the options; the cell then shows it. `onChange` gets the hex on commit (pointer
   * released, Enter, eyedropper) or when the popover closes with a colour not yet committed (outside click, the cell).
   * Escape closes it and drops only the uncommitted preview; a colour already committed stays.
   */
  custom?: boolean
  /** 22 px circles 8 px apart on one line spread across the column (the catalog Label row); touch targets do not grow. */
  compact?: boolean
}
