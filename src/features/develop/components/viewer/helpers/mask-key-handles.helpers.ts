/** Pure parts of the gradient gizmo's keyboard twin: where each handle sits and how its value is announced. */

import type { LinearMask, MaskHandle, RadialMask } from "@/shared/entities/masks"
import type { Point } from "@/features/develop/components/viewer/types/mask-geometry.types"
import { rotateDelta } from "./mask-geometry.helpers"

/**
 * Formats a normalised value as a percentage.
 * @param v - The normalised value.
 * @returns E.g. `42.0%`.
 */
const pct = (v: number): string => `${(v * 100).toFixed(1)}%`

/**
 * The display position of every handle of a gradient mask.
 * @param mask - The gradient mask.
 * @param toDisplay - Maps a normalised image point to display pixels.
 * @param fullDispW - Full display width in pixels.
 * @param fullDispH - Full display height in pixels.
 * @returns One entry per handle.
 */
export function maskHandlePositions(
  mask: LinearMask | RadialMask,
  toDisplay: (p: Point) => Point,
  fullDispW: number,
  fullDispH: number
): Array<{ handle: MaskHandle; at: Point }> {
  if (mask.kind === "linear") {
    return [
      { handle: "start", at: toDisplay({ x: mask.x0, y: mask.y0 }) },
      { handle: "end", at: toDisplay({ x: mask.x1, y: mask.y1 }) }
    ]
  }
  const c = toDisplay({ x: mask.cx, y: mask.cy })
  /**
   * A point offset from the ellipse centre, rotated with the ellipse.
   * @param dx - Offset along the ellipse's x axis.
   * @param dy - Offset along its y axis.
   * @returns The point.
   */
  const at = (dx: number, dy: number): Point => {
    const d = rotateDelta({ x: dx, y: dy }, mask.angle)
    return { x: c.x + d.x, y: c.y + d.y }
  }
  return [
    { handle: "center", at: c },
    { handle: "rx", at: at(mask.rx * fullDispW, 0) },
    { handle: "ry", at: at(0, mask.ry * fullDispH) }
  ]
}

/**
 * The value a screen reader announces after a handle is nudged.
 * @param handle - The nudged handle.
 * @param mask - The mask after the nudge.
 * @returns The formatted value, or "" when the handle does not fit the mask kind.
 */
export function maskHandleValueText(handle: MaskHandle, mask: LinearMask | RadialMask): string {
  if (mask.kind === "linear") {
    if (handle === "end") return `${pct(mask.x1)}, ${pct(mask.y1)}`
    if (handle === "start") return `${pct(mask.x0)}, ${pct(mask.y0)}`
    return ""
  }
  if (handle === "rx") return pct(mask.rx)
  if (handle === "ry") return pct(mask.ry)
  return `${pct(mask.cx)}, ${pct(mask.cy)}`
}
