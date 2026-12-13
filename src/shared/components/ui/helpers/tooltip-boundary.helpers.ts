import type { BoundaryRect } from "../types/tooltip-boundary.types"

/**
 * The area a tooltip must stay inside: the screen cut down by every ancestor of the trigger that clips or scrolls its
 * content (a side panel, a scrolling list), so the tooltip stays off the panel's edge instead of spilling over it.
 * @param trigger - The element the tooltip points at.
 * @returns The visible region the trigger lives in.
 */
export function clippingRect(trigger: HTMLElement): BoundaryRect {
  let left = 0
  let top = 0
  let right = document.documentElement.clientWidth
  let bottom = document.documentElement.clientHeight
  for (let el = trigger.parentElement; el && el !== document.body; el = el.parentElement) {
    const style = getComputedStyle(el)
    if (style.overflowX === "visible" && style.overflowY === "visible") continue
    const r = el.getBoundingClientRect()
    left = Math.max(left, r.left)
    top = Math.max(top, r.top)
    right = Math.min(right, r.right)
    bottom = Math.min(bottom, r.bottom)
  }
  return { x: left, y: top, width: Math.max(0, right - left), height: Math.max(0, bottom - top) }
}
