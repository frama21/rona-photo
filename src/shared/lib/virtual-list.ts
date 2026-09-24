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

/**
 * Items to render for the current scroll position. Total function: bad input yields an empty range, never NaN.
 * @returns The first and last index to render and the total size.
 */
export function computeRange({ count, itemSize, scrollOffset, viewportSize, overscan }: RangeInput): Range {
  const totalSize = count > 0 && itemSize > 0 ? count * itemSize : 0
  if (totalSize === 0 || viewportSize <= 0) return { start: 0, end: -1, totalSize }
  const offset = Math.min(Math.max(0, scrollOffset), Math.max(0, totalSize - viewportSize))
  const first = Math.floor(offset / itemSize)
  const last = Math.ceil((offset + viewportSize) / itemSize) - 1
  return {
    start: Math.max(0, first - overscan),
    end: Math.min(count - 1, last + overscan),
    totalSize
  }
}

/**
 * Leading edge of an item along the scroll axis.
 * @param index - The item index.
 * @param itemSize - Size of one item including its gap.
 * @returns The offset in pixels.
 */
export function offsetOf(index: number, itemSize: number): number {
  return index * itemSize
}

export type Align = "start" | "center" | "end" | "auto"

/**
 * Scroll offset that brings `index` into view. `auto` moves as little as possible (and not at all when the item is
 * already fully visible) — what a filmstrip wants for "keep the active photo in view". Always within [0, max scroll].
 * @param index - The item to show.
 * @param opts - Item size, viewport size, current offset, count and alignment.
 * @param opts.itemSize - Size of one item including its gap.
 * @param opts.viewportSize - Visible size of the scroll container.
 * @param opts.scrollOffset - Current scroll offset.
 * @param opts.count - Number of items.
 * @param opts.align - `auto` (minimal move), `start`, `center` or `end`.
 * @returns The scroll offset.
 */
export function scrollOffsetFor(
  index: number,
  opts: { itemSize: number; viewportSize: number; scrollOffset: number; count: number; align?: Align }
): number {
  const { itemSize, viewportSize, scrollOffset, count, align = "auto" } = opts
  const max = Math.max(0, count * itemSize - viewportSize)
  const start = offsetOf(index, itemSize)
  const end = start + itemSize
  const current = Math.min(Math.max(0, scrollOffset), max) // a stale offset past the end must not count as "visible"
  let target: number
  switch (align) {
    case "start":
      target = start
      break
    case "end":
      target = end - viewportSize
      break
    case "center":
      target = start - (viewportSize - itemSize) / 2
      break
    default:
      if (start < current) target = start
      else if (end > current + viewportSize) target = end - viewportSize
      else target = current
  }
  return Math.min(Math.max(0, target), max)
}
