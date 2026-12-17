/**
 * What a stored tone curve may hold (ADR-0052): validation and "does it do anything", which every settings load needs.
 * The math that bends tones is in tone-curve-math.helpers, outside the startup download.
 */
import type { CurvePoint, ToneCurve } from "../types"
import { CURVE_CHANNELS, CURVE_MAX_POINTS, CURVE_MIN_GAP, SPLIT_MIN_GAP } from "../constants"

/**
 * Clamps a number into [lo, hi].
 * @param v - The value.
 * @param lo - Lower bound.
 * @param hi - Upper bound.
 * @returns The clamped value.
 */
export const clamp = (v: number, lo: number, hi: number): number => Math.min(hi, Math.max(lo, v))

/**
 * A point list from untrusted data (sidecar, preset, old database): finite pairs inside 0..1, sorted by input,
 * neighbours at least CURVE_MIN_GAP apart, at most CURVE_MAX_POINTS. Anything unusable becomes a straight line.
 * @param value - The stored value.
 * @returns A valid point list.
 */
export function sanitizeCurvePoints(value: unknown): CurvePoint[] {
  const points: CurvePoint[] = []
  if (Array.isArray(value))
    for (const p of value) {
      if (!Array.isArray(p) || p.length < 2) continue
      const [x, y] = [Number(p[0]), Number(p[1])]
      if (Number.isFinite(x) && Number.isFinite(y)) points.push([clamp(x, 0, 1), clamp(y, 0, 1)])
    }
  points.sort((a, b) => a[0] - b[0])
  const out: CurvePoint[] = []
  for (const p of points) if (!out.length || p[0] - out.at(-1)![0] >= CURVE_MIN_GAP) out.push(p)
  if (out.length > CURVE_MAX_POINTS) out.splice(CURVE_MAX_POINTS - 1, out.length - CURVE_MAX_POINTS)
  return out.length >= 2
    ? out
    : [
        [0, 0],
        [1, 1]
      ]
}

/**
 * Keeps the parametric numbers in range and the three splits in order, in place.
 * @param curve - The tone curve (mutated).
 */
export function clampToneCurve(curve: ToneCurve): void {
  for (const ch of CURVE_CHANNELS) curve[ch] = sanitizeCurvePoints(curve[ch])
  /**
   * A finite number, or the fallback (a partial preset may omit a field).
   * @param v - The stored value.
   * @param fallback - The default.
   * @returns The number.
   */
  const num = (v: unknown, fallback: number) => (Number.isFinite(Number(v)) && v !== null ? Number(v) : fallback)
  for (const k of ["shadows", "darks", "lights", "highlights"] as const)
    curve[k] = clamp(num(curve[k], 0), -100, 100)
  curve.shadowSplit = num(curve.shadowSplit, 25)
  curve.midtoneSplit = num(curve.midtoneSplit, 50)
  curve.highlightSplit = num(curve.highlightSplit, 75)
  const g = SPLIT_MIN_GAP
  curve.shadowSplit = clamp(curve.shadowSplit, g, 100 - 3 * g)
  curve.midtoneSplit = clamp(curve.midtoneSplit, curve.shadowSplit + g, 100 - 2 * g)
  curve.highlightSplit = clamp(curve.highlightSplit, curve.midtoneSplit + g, 100 - g)
}

/**
 * Whether a point curve is the straight identity line.
 * @param points - The points.
 * @returns True for exactly (0,0)-(1,1).
 */
export function isStraightCurve(points: readonly CurvePoint[] | undefined): boolean {
  return (
    points?.length === 2 && points[0][0] === 0 && points[0][1] === 0 && points[1][0] === 1 && points[1][1] === 1
  )
}

/**
 * Whether the parametric part moves nothing.
 * @param curve - The tone curve.
 * @returns True when every region is at zero.
 */
export function isParametricFlat(curve: ToneCurve): boolean {
  return !curve.shadows && !curve.darks && !curve.lights && !curve.highlights
}

/**
 * Whether the whole tone curve leaves the image unchanged.
 * @param curve - The tone curve.
 * @returns True when it does nothing.
 */
export function isToneCurveIdentity(curve: ToneCurve): boolean {
  return isParametricFlat(curve) && CURVE_CHANNELS.every(ch => isStraightCurve(curve[ch]))
}
