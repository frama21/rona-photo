/** One row to render in a variable-height virtual list. */
export interface VariableItem {
  index: number
  /** Leading edge along the scroll axis, in px. */
  start: number
}

/** What `visibleRows` returns. */
export interface VariableRange {
  /** First and last row to render (inclusive); end < start when nothing is visible. */
  start: number
  end: number
}
