/**
 * Guided Upright solver (PRD §4.4.4). The user draws 2–4 lines that are meant
 * to be vertical or horizontal in the real world; this recovers the perspective
 * keystone that would make them so, mapped onto the engine's existing separable
 * keystone (geometry.vertical / geometry.horizontal), NOT a full homography —
 * the shader's `uPerspective` is exactly two scalars, one per axis.
 *
 * Method: each drawn line becomes a homogeneous line in the shader's centered,
 * y-up frame; the vanishing point of the like-tagged lines is their pairwise
 * intersection (averaged for 3–4). A finite vanishing point means the lines
 * converge; sending it to infinity is the correction. The vertical keystone is
 * driven by the vertical guides' vanishing-point *y*, the horizontal keystone
 * by the horizontal guides' *x*, matching the shader's `p.x /= 1 + kv·1.2·p.y`
 * and `p.y /= 1 + kh·1.2·p.x`.
 */

import { clamp } from "@/core/helpers"
import type { GuideLine, Pt, GuidedUprightResult } from "@/modules/develop/crop/types/guided-upright.types"

/**
 * [0,1] y-down → the shader's centered, y-up frame.
 * @param nx - Normalised x.
 * @param ny - Normalised y.
 * @returns The centred point.
 */
function centered(nx: number, ny: number): Pt {
  return { x: nx - 0.5, y: 0.5 - ny }
}

/**
 * Homogeneous line (a,b,c) through two centered points.
 * @param p - One point.
 * @param q - The other point.
 * @returns The line's coefficients.
 */
function lineThrough(p: Pt, q: Pt): { a: number; b: number; c: number } {
  return { a: p.y - q.y, b: q.x - p.x, c: p.x * q.y - p.y * q.x }
}

/**
 * Intersection of two homogeneous lines, or null when (near-)parallel.
 * @param l1 - One line.
 * @param l2 - The other line.
 * @returns The intersection, or null.
 */
function intersect(l1: { a: number; b: number; c: number }, l2: { a: number; b: number; c: number }): Pt | null {
  const x = l1.b * l2.c - l1.c * l2.b
  const y = l1.c * l2.a - l1.a * l2.c
  const w = l1.a * l2.b - l1.b * l2.a
  if (Math.abs(w) < 1e-6) return null // parallel → vanishing point at infinity
  return { x: x / w, y: y / w }
}

/**
 * Averaged pairwise vanishing point of a set of like-tagged lines.
 * @param lines - Guides tagged with the same axis.
 * @returns The vanishing point, or null with fewer than two usable lines.
 */
function vanishingPoint(lines: GuideLine[]): Pt | null {
  if (lines.length < 2) return null
  const homog = lines.map(l => lineThrough(centered(l.x1, l.y1), centered(l.x2, l.y2)))
  const pts: Pt[] = []
  for (let i = 0; i < homog.length; i++) {
    for (let j = i + 1; j < homog.length; j++) {
      const p = intersect(homog[i], homog[j])
      if (p) pts.push(p)
    }
  }
  if (pts.length === 0) return null
  const sx = pts.reduce((s, p) => s + p.x, 0) / pts.length
  const sy = pts.reduce((s, p) => s + p.y, 0) / pts.length
  return { x: sx, y: sy }
}

/**
 * Keystone amount for one axis from its vanishing-point coordinate.
 * @param c - The vanishing point's coordinate along the axis (frame-centred).
 * @returns The unclamped keystone value, and whether the point lies inside the frame (unreliable, extreme keystone).
 */
function keystone(c: number): { value: number; unreliable: boolean } {
  let value: number
  if (Math.abs(c) > 1e-3) value = 100 / (1.2 * c)
  else value = c >= 0 ? 100 : -100
  return { value, unreliable: Math.abs(c) < 0.5 }
}

/**
 * Solves keystone corrections from the drawn guides.
 * @param lines - The drawn guides.
 * @returns The vertical and horizontal keystone values.
 */
export function solveGuidedUpright(lines: GuideLine[]): GuidedUprightResult {
  const vVP = vanishingPoint(lines.filter(l => l.axis === "vertical"))
  const hVP = vanishingPoint(lines.filter(l => l.axis === "horizontal"))

  let vertical = 0
  let horizontal = 0
  let clamped = false

  // A vanishing point inside the frame means the guides cross within the image — an unreliable,
  // extreme keystone. Flag it, and let the final clamp bound the value.
  if (vVP) {
    const k = keystone(vVP.y)
    vertical = k.value
    clamped ||= k.unreliable
  }
  if (hVP) {
    const k = keystone(hVP.x)
    horizontal = k.value
    clamped ||= k.unreliable
  }

  const cv = clamp(vertical, -100, 100)
  const ch = clamp(horizontal, -100, 100)
  if (cv !== vertical || ch !== horizontal) clamped = true

  return { vertical: Math.round(cv), horizontal: Math.round(ch), clamped }
}
