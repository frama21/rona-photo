import type * as React from "react"

/** An icon button at the right of a list row (delete, restore). */
export interface RowAction {
  label: string
  icon: React.ReactNode
  onClick: () => void
  /** Deleting: tinted like the error colour. */
  danger?: boolean
}

export interface ListRowProps {
  /** The one-line main text (preset name, history step, snapshot name). */
  label: string
  /** A small tabular note: at the right, or on a second line when `twoLine`. */
  meta?: string
  twoLine?: boolean
  /** The row in use (`aria-current`). */
  selected?: boolean
  /** A built-in row that is not active (the "Import" state in history). */
  muted?: boolean
  /** Pressing the row (apply, jump to, preview on touch). */
  onSelect?: () => void
  /** True while the pointer or focus is on the row (drives the preview pane); false when it leaves. */
  onHover?: (on: boolean) => void
  actions?: RowAction[]
  title?: string
}

export interface ListGroupProps {
  title?: string
  children: React.ReactNode
}
