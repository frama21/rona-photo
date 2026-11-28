export interface SegmentedOption {
  value: string
  label: string
  /** Optional icon before the label (decorative). */
  icon?: React.ReactNode
}

export interface SegmentedControlProps {
  /** The group's name for screen readers. */
  label: string
  /** 2 to 4 mutually exclusive options. */
  options: readonly SegmentedOption[]
  value: string
  onChange: (value: string) => void
  disabled?: boolean
}
