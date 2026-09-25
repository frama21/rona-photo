/**
 * Fixed-size 1-D virtualisation core (SRS-LIB-001, ADR-0005): pure functions, no React, no DOM.
 * Given the scroll offset, viewport size and item size it returns which items to render and where they sit. The grid
 * virtualises ROWS and the filmstrip virtualises columns with the same core; only the item size differs.
 */

export interface RangeInput {
  /** Number of items (rows for the grid). */
  count: number
  /** Item size along the scroll axis INCLUDING the gap after it, in px. */
  itemSize: number
  scrollOffset: number
  viewportSize: number
  /** Extra items rendered before and after the visible ones. */
  overscan: number
}

export interface Range {
  /** First and last (inclusive) item to render; start > end when there is nothing to render. */
  start: number
  end: number
  /** Scrollable extent of all items. */
  totalSize: number
}

export type Align = "start" | "center" | "end" | "auto"
