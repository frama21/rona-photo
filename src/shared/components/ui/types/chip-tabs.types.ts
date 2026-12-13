import * as React from "react"

interface ChipTab {
  value: string
  label: string
  /** Shows the tab as a round icon-only button (DS GraphEditor Curve modes); `label` becomes its name and tooltip. */
  icon?: React.ReactNode
  /** A thin divider before this tab (Lightroom's line before Global in Color Grading). */
  separatorBefore?: boolean
  content: React.ReactNode
}

export interface ChipTabsProps {
  tabs: ChipTab[]
  "aria-label": string
  /** Controlled selection; omit (with `defaultValue`) to let the chips manage it. */
  value?: string
  defaultValue?: string
  onValueChange?: (value: string) => void
  className?: string
  /** Controls at the end of the chip row (e.g. a Done button); they stay put while the chips scroll. */
  trailing?: React.ReactNode
  /** Keep the surrounding panel's scroll position when the choice changes (chips nested inside a section). */
  keepScroll?: boolean
}
