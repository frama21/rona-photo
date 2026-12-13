/** Pure point-list edits and drawing math for the Curve editor (ADR-0052). */
import { CURVE_MAX_POINTS, CURVE_MIN_GAP, type CurvePoint, type ToneCurve } from "@/shared/entities/edit-settings"
import { GRAPH_SIZE } from "../constants/tone-curve.constants"
import type { ParametricRegion } from "../types/tone-curve.types"

/**
 * Clamps a number into [lo, hi].
 * @param v - The value.
 * @param lo - Lower bound.
 * @param hi - Upper bound.
 * @returns The clamped value.
 */
const clamp = (v: number, lo: number, hi: number): number => Math.min(hi, Math.max(lo, v))

/**
 * An SVG path of a curve over the graph (y up), sampled finely enough to look smooth.
 * @param f - The curve, input and output 0..1.
 * @returns The path's `d`.
 */
export function curvePath(f: (x: number) => number): string {
  const steps = 96
  let d = ""
  for (let i = 0; i <= steps; i++) {
    const x = i / steps
    d += `${i ? "L" : "M"}${(x * GRAPH_SIZE).toFixed(1)} ${((1 - f(x)) * GRAPH_SIZE).toFixed(1)}`
  }
  return d
}

/**
 * Moves one point, keeping it inside the graph and between its neighbours.
 * @param points - The points.
 * @param index - Which point.
 * @param x - New input 0..1.
 * @param y - New output 0..1.
 * @returns A new point list.
 */
export function movePoint(points: readonly CurvePoint[], index: number, x: number, y: number): CurvePoint[] {
  const lo = index > 0 ? points[index - 1][0] + CURVE_MIN_GAP : 0
  const hi = index < points.length - 1 ? points[index + 1][0] - CURVE_MIN_GAP : 1
  const next = points.map(p => [...p] as CurvePoint)
  next[index] = [round(clamp(x, lo, hi)), round(clamp(y, 0, 1))]
  return next
}

/**
 * Adds a point where there is room for one.
 * @param points - The points.
 * @param x - Input 0..1.
 * @param y - Output 0..1.
 * @returns The new list and the new point's index, or null when full or too close to a neighbour.
 */
export function addPoint(
  points: readonly CurvePoint[],
  x: number,
  y: number
): { points: CurvePoint[]; index: number } | null {
  if (points.length >= CURVE_MAX_POINTS) return null
  const index = points.findIndex(p => p[0] > x)
  // Only between the end points, and not on top of a neighbour.
  if (index <= 0) return null
  if (x - points[index - 1][0] < CURVE_MIN_GAP || points[index][0] - x < CURVE_MIN_GAP) return null
  const next = points.map(p => [...p] as CurvePoint)
  next.splice(index, 0, [round(x), round(clamp(y, 0, 1))])
  return { points: next, index }
}

/**
 * Removes a middle point; the black and white end points stay.
 * @param points - The points.
 * @param index - Which point.
 * @returns A new list, or null when the point cannot be removed.
 */
export function removePoint(points: readonly CurvePoint[], index: number): CurvePoint[] | null {
  if (index <= 0 || index >= points.length - 1) return null
  return points.filter((_, i) => i !== index).map(p => [...p] as CurvePoint)
}

/**
 * The parametric region under an input value.
 * @param curve - The tone curve (for the splits).
 * @param x - Input 0..1.
 * @returns The region.
 */
export function regionAt(curve: ToneCurve, x: number): ParametricRegion {
  const v = x * 100
  if (v < curve.shadowSplit) return "shadows"
  if (v < curve.midtoneSplit) return "darks"
  if (v < curve.highlightSplit) return "lights"
  return "highlights"
}

/**
 * A value as a 0..255 level, the scale photographers read curves in.
 * @param v - The value 0..1.
 * @returns The level.
 */
export function toLevel(v: number): number {
  return Math.round(v * 255)
}

/**
 * Keeps stored coordinates short (sidecars, history) without visible loss.
 * @param v - The value.
 * @returns The value rounded to 4 decimals.
 */
function round(v: number): number {
  return Math.round(v * 10000) / 10000
}
