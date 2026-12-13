import { useLayoutEffect, useRef } from "react"
import { classifyGridChange } from "@/shared/helpers/grid-diff.helpers"
import { prefersReducedMotion, readMotionTokens } from "@/shared/helpers/motion.helpers"
import { GAP, PADDING } from "../components/grid/constants/image-grid.constants"
import { MAX_ANIMATED, MAX_GHOSTS } from "../constants/grid-animation.constants"
import type { GridAnimationParams, GridSnapshot } from "../types/grid-animation.types"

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
    const cells = new Map<string, number>()
    for (const row of p.rows) {
      for (let col = 0; col < p.columns; col++) {
        const index = row.index * p.columns + col
        const id = p.visibleIds[index]
        if (id) cells.set(id, index)
      }
    }
    const nodes = new Map<string, HTMLElement>()
    for (const el of grid.querySelectorAll<HTMLElement>("[data-cell-id]")) nodes.set(el.dataset.cellId!, el)
    const layout = `${p.columns}:${p.colWidth}:${p.rowHeight}`
    const prev = last.current
    last.current = { cells, nodes, layout, scrollTop: scroll.scrollTop, visibleIds: p.visibleIds }
    if (!prev || prev.layout !== layout || prev.visibleIds === p.visibleIds) return
    if (Math.abs(prev.scrollTop - scroll.scrollTop) > 0.5 || prefersReducedMotion()) return

    const inList = new Set(p.visibleIds)
    const change = classifyGridChange(prev.cells, cells, id => inList.has(id))
    if (change.moved.length > MAX_ANIMATED || change.entering.length > MAX_ANIMATED) return
    const { base, easing } = readMotionTokens()
    const opts = { duration: base, easing, fill: "backwards" } as const
    /**
     * Where a list position sits in the grid, relative to the scroll container's content.
     * @param index - The position.
     * @returns Left and top in px.
     */
    const at = (index: number) => ({
      x: PADDING + (index % p.columns) * (p.colWidth + GAP),
      y: PADDING + Math.floor(index / p.columns) * (p.rowHeight + GAP)
    })
    const reach = scroll.clientHeight * 1.5

    for (const { id, from, to } of change.moved) {
      const node = nodes.get(id)
      if (!node?.animate) continue
      const a = at(from)
      const b = at(to)
      // Coming from far away off screen: glide would be a blur across the grid, fade in instead.
      if (Math.abs(a.y - b.y) > reach) node.animate([{ opacity: 0 }, { opacity: 1 }], opts)
      else node.animate([{ transform: `translate(${a.x - b.x}px, ${a.y - b.y}px)` }, { transform: "none" }], opts)
    }
    for (const { id } of change.entering) {
      nodes.get(id)?.animate?.(
        [
          { opacity: 0, transform: "scale(0.92)" },
          { opacity: 1, transform: "none" }
        ],
        opts
      )
    }
    if (change.leaving.length > MAX_GHOSTS) return
    for (const { id, from } of change.leaving) {
      const old = prev.nodes.get(id)
      if (!old?.animate) continue
      const ghost = old.cloneNode(true) as HTMLElement
      const { x, y } = at(from)
      ghost.removeAttribute("data-cell-id")
      ghost.setAttribute("aria-hidden", "true")
      ghost.inert = true
      Object.assign(ghost.style, {
        position: "absolute",
        left: `${x}px`,
        top: `${y}px`,
        width: `${p.colWidth}px`,
        height: `${p.rowHeight}px`,
        pointerEvents: "none"
      })
      scroll.appendChild(ghost)
      /**
       * Takes the ghost off once it has faded (or the animation was cancelled).
       * @returns Nothing.
       */
      const done = () => ghost.remove()
      const anim = ghost.animate(
        [
          { opacity: 1, transform: "none" },
          { opacity: 0, transform: "scale(0.92)" }
        ],
        opts
      )
      anim.onfinish = done
      anim.oncancel = done
    }
  })
}
