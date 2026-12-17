import { useLayoutEffect, useRef } from "react"
import { gridCells, gridNodes, playGridChange } from "../helpers"
import type { GridAnimationParams, GridSnapshot } from "../types"

/**
 * Makes a filter, sort, removal or undo visible in the grid: cells that move glide to their new place (FLIP), cells that
 * appear where another was fade in, and removed photos fade out from where they were. Scrolling, resizing, a different
 * thumbnail size, bulk changes and reduced motion never animate. Only `transform` and `opacity` run, through the
 * Web Animations API, on the few cells rendered (the grid is virtualised).
 * @param p - The grid's elements and layout.
 */
export function useGridChangeAnimation(p: GridAnimationParams): void {
  const last = useRef<GridSnapshot | null>(null)

  useLayoutEffect(() => {
    const grid = p.gridRef.current
    const scroll = p.scrollRef.current
    if (!grid || !scroll) return
    const layout = `${p.columns}:${p.colWidth}:${p.rowHeight}`
    const prev = last.current
    const next: GridSnapshot = {
      cells: gridCells(p),
      nodes: gridNodes(grid),
      layout,
      scrollTop: scroll.scrollTop,
      visibleIds: p.visibleIds
    }
    last.current = next
    if (prev?.layout !== layout || prev.visibleIds === p.visibleIds) return
    playGridChange(p, prev, next, scroll)
  })
}
