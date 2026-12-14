export interface PanelSection {
  value: string
  label: string
  content: React.ReactNode
  /** Desktop only: set false for a leading section that has no heading of its own. */
  heading?: boolean
}
