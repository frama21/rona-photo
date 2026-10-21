import type { VariableRange } from "@/shared/types/variable-list.types"

/**
 * Where each row starts when rows have different heights: the running sum of the heights before it, with `gap` between
 * rows. The last entry is the total size.
 * @param heights - The height of each row (measured, or an estimate until measured).
 * @param gap - Space between rows, in px.
 * @returns `heights.length + 1` offsets: row i spans `offsets[i]` to `offsets[i + 1] - gap`.
 */
export function rowOffsets(heights: readonly number[], gap = 0): number[] {
  const offsets = new Array<number>(heights.length + 1)
  offsets[0] = 0
  for (let i = 0; i < heights.length; i++) offsets[i + 1] = offsets[i] + heights[i] + gap
  return offsets
}

/**
 * The rows to render for a scroll position: those intersecting the viewport, plus `overscan` on each side. Binary search,
 * so it stays cheap for long lists.
 * @param offsets - From `rowOffsets`.
 * @param scrollOffset - The scroll position.
 * @param viewportSize - The visible size.
 * @param overscan - Extra rows on each side.
 * @returns The first and last row to render.
 */
export function visibleRows(
  offsets: readonly number[],
  scrollOffset: number,
  viewportSize: number,
  overscan: number
): VariableRange {
  const count = offsets.length - 1
  if (count <= 0 || viewportSize <= 0) return { start: 0, end: -1 }
  /**
   * The last row whose start is at or before a position.
   * @param pos - The position.
   * @returns The row index.
   */
  const rowAt = (pos: number) => {
    let lo = 0
    let hi = count - 1
    while (lo < hi) {
      const mid = (lo + hi + 1) >> 1
      if (offsets[mid] <= pos) lo = mid
      else hi = mid - 1
    }
    return lo
  }
  const first = rowAt(Math.max(0, scrollOffset))
  const last = rowAt(scrollOffset + viewportSize)
  return { start: Math.max(0, first - overscan), end: Math.min(count - 1, last + overscan) }
}
