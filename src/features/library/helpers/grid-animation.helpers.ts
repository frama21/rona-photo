import { classifyGridChange, prefersReducedMotion, readMotionTokens } from "@/shared/helpers"
import { GAP, PADDING } from "../components/grid/constants"
import { MAX_ANIMATED, MAX_GHOSTS } from "../constants"
import type { GridAnimateOptions, GridAnimationParams, GridChange, GridPlace, GridSnapshot } from "../types"

/**
 * The list position of every photo that is rendered in the virtual rows.
 * @param p - The grid's elements and layout.
 * @returns Photo id to list position.
 */
export function gridCells(p: GridAnimationParams): Map<string, number> {
  const cells = new Map<string, number>()
  for (const row of p.rows) {
    for (let col = 0; col < p.columns; col++) {
      const index = row.index * p.columns + col
      const id = p.visibleIds[index]
      if (id) cells.set(id, index)
    }
  }
  return cells
}

/**
 * The cell elements currently in the grid.
 * @param grid - The grid element.
 * @returns Photo id to its element.
 */
export function gridNodes(grid: HTMLElement): Map<string, HTMLElement> {
  const nodes = new Map<string, HTMLElement>()
  for (const el of grid.querySelectorAll<HTMLElement>("[data-cell-id]")) nodes.set(el.dataset.cellId!, el)
  return nodes
}

/**
 * Plays the glide, fade-in and fade-out that show how the grid changed since the last render. Nothing runs when the
 * scroll position moved, motion is reduced, or the change is too big to read as an animation.
 * @param p - The grid's elements and layout.
 * @param prev - The grid as of the last render.
 * @param next - The grid as of this render.
 * @param scroll - The scroll container (removed photos fade out inside it).
 */
export function playGridChange(
  p: GridAnimationParams,
  prev: GridSnapshot,
  next: GridSnapshot,
  scroll: HTMLElement
): void {
  if (Math.abs(prev.scrollTop - scroll.scrollTop) > 0.5 || prefersReducedMotion()) return
  const inList = new Set(p.visibleIds)
  const change = classifyGridChange(prev.cells, next.cells, id => inList.has(id))
  if (change.moved.length > MAX_ANIMATED || change.entering.length > MAX_ANIMATED) return
  const { base, easing } = readMotionTokens()
  const opts: GridAnimateOptions = { duration: base, easing, fill: "backwards" }
  /**
   * Where a list position sits in the grid, relative to the scroll container's content.
   * @param index - The position.
   * @returns Left and top in px.
   */
  const at: GridPlace = index => ({
    x: PADDING + (index % p.columns) * (p.colWidth + GAP),
    y: PADDING + Math.floor(index / p.columns) * (p.rowHeight + GAP)
  })
  const { nodes } = next
  animateMoved(change.moved, nodes, at, scroll.clientHeight * 1.5, opts)
  for (const { id } of change.entering) {
    nodes.get(id)?.animate?.(
      [
        { opacity: 0, transform: "scale(0.92)" },
        { opacity: 1, transform: "none" }
      ],
      opts
    )
  }
  if (change.leaving.length <= MAX_GHOSTS) fadeOutLeaving(change.leaving, prev.nodes, at, p, scroll, opts)
}

/**
 * Glides each moved cell from its old place to its new one.
 * @param moved - The cells that changed position.
 * @param nodes - The current cell elements.
 * @param at - Maps a list position to its place in the grid.
 * @param reach - The distance past which a glide would be a blur, so the cell fades in instead.
 * @param opts - The animation options.
 */
function animateMoved(
  moved: GridChange["moved"],
  nodes: Map<string, HTMLElement>,
  at: GridPlace,
  reach: number,
  opts: GridAnimateOptions
): void {
  for (const { id, from, to } of moved) {
    const node = nodes.get(id)
    if (!node?.animate) continue
    const a = at(from)
    const b = at(to)
    // Coming from far away off screen: glide would be a blur across the grid, fade in instead.
    if (Math.abs(a.y - b.y) > reach) node.animate([{ opacity: 0 }, { opacity: 1 }], opts)
    else node.animate([{ transform: `translate(${a.x - b.x}px, ${a.y - b.y}px)` }, { transform: "none" }], opts)
  }
}

/**
 * Fades out a copy of each removed photo where it was, then takes the copy off.
 * @param leaving - The photos that left the list.
 * @param oldNodes - The cell elements of the last render.
 * @param at - Maps a list position to its place in the grid.
 * @param p - The grid's elements and layout.
 * @param scroll - The scroll container the copies live in.
 * @param opts - The animation options.
 */
function fadeOutLeaving(
  leaving: GridChange["leaving"],
  oldNodes: Map<string, HTMLElement>,
  at: GridPlace,
  p: GridAnimationParams,
  scroll: HTMLElement,
  opts: GridAnimateOptions
): void {
  for (const { id, from } of leaving) {
    const old = oldNodes.get(id)
    if (!old?.animate) continue
    const ghost = old.cloneNode(true) as HTMLElement
    const { x, y } = at(from)
    delete ghost.dataset.cellId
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
}
