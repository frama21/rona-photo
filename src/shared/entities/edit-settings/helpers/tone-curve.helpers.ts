/**
 * Tone-curve math (ADR-0052), shared by every render path (WebGL2, WebGPU, CPU) and the Curve editor, so Develop,
 * thumbnails and export bend tones the same way: parametric regions first, then the RGB point curve, then each
 * channel's own point curve.
 */
import type { CurvePoint, ToneCurve } from "../types/edit-settings.types"
import {
  CURVE_CHANNELS,
  CURVE_MAX_POINTS,
  CURVE_MIN_GAP,
  CURVE_SAMPLES,
  PARAMETRIC_STRENGTH,
  SPLIT_MIN_GAP
} from "../constants/tone-curve.constants"

/**
 * Clamps a number into [lo, hi].
 * @param v - The value.
 * @param lo - Lower bound.
 * @param hi - Upper bound.
 * @returns The clamped value.
 */
const clamp = (v: number, lo: number, hi: number): number => Math.min(hi, Math.max(lo, v))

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

/**
 * A natural cubic spline through the points, flat outside them and clamped to 0..1 (the way a drawn tone curve
 * behaves: smooth through every point, cut at black and white where it overshoots).
 * @param points - Sorted points, at least two.
 * @returns The curve as a function of input 0..1.
 */
export function pointCurve(points: readonly CurvePoint[]): (x: number) => number {
  const n = points.length
  const xs = points.map(p => p[0])
  const ys = points.map(p => p[1])
  // Second derivatives (natural ends: zero), Thomas algorithm on the tridiagonal system.
  const m = new Float64Array(n)
  if (n > 2) {
    const c = new Float64Array(n)
    const d = new Float64Array(n)
    for (let i = 1; i < n - 1; i++) {
      const h0 = xs[i] - xs[i - 1]
      const h1 = xs[i + 1] - xs[i]
      const r = 6 * ((ys[i + 1] - ys[i]) / h1 - (ys[i] - ys[i - 1]) / h0)
      const b = 2 * (h0 + h1) - h0 * c[i - 1]
      c[i] = h1 / b
      d[i] = (r - h0 * d[i - 1]) / b
    }
    for (let i = n - 2; i >= 1; i--) m[i] = d[i] - c[i] * m[i + 1]
  }
  return (x: number): number => {
    if (x <= xs[0]) return clamp(ys[0], 0, 1)
    if (x >= xs[n - 1]) return clamp(ys[n - 1], 0, 1)
    let i = 1
    while (xs[i] < x) i++
    const h = xs[i] - xs[i - 1]
    const a = (xs[i] - x) / h
    const b = 1 - a
    const y = a * ys[i - 1] + b * ys[i] + ((a * a * a - a) * m[i - 1] + (b * b * b - b) * m[i]) * ((h * h) / 6)
    return clamp(y, 0, 1)
  }
}

/**
 * The parametric curve: each region lifts or lowers a smooth bump centred on it, black and white stay put, and the
 * result never falls as input rises.
 * @param curve - The tone curve.
 * @returns The curve as a function of input 0..1.
 */
export function parametricCurve(curve: ToneCurve): (x: number) => number {
  if (isParametricFlat(curve)) return x => x
  const edges = [0, curve.shadowSplit / 100, curve.midtoneSplit / 100, curve.highlightSplit / 100, 1]
  const amounts = [curve.shadows, curve.darks, curve.lights, curve.highlights].map(a => a / 100)
  /**
   * Smoothstep from 0 to 1 over [0, e].
   * @param e - Ramp width.
   * @param t - Input.
   * @returns The ramp.
   */
  const ramp = (e: number, t: number) => {
    const u = clamp(t / e, 0, 1)
    return u * u * (3 - 2 * u)
  }
  /**
   * Raw parametric output before the monotone pass.
   * @param x - Input.
   * @returns Output.
   */
  const raw = (x: number) => {
    let off = 0
    for (let r = 0; r < 4; r++) {
      if (!amounts[r]) continue
      const centre = (edges[r] + edges[r + 1]) / 2
      const half = Math.max(edges[r + 1] - edges[r], 0.1)
      const u = (x - centre) / half
      if (Math.abs(u) < 1) off += amounts[r] * 0.5 * (1 + Math.cos(Math.PI * u))
    }
    return x + off * PARAMETRIC_STRENGTH * ramp(0.1, x) * ramp(0.1, 1 - x)
  }
  // Fine monotone table, then linear lookup: strong opposite neighbours cannot fold the curve back.
  const N = 256
  const table = new Float64Array(N + 1)
  for (let i = 0; i <= N; i++) table[i] = clamp(Math.max(raw(i / N), i ? table[i - 1] : 0), 0, 1)
  return (x: number): number => {
    const t = clamp(x, 0, 1) * N
    const i = Math.min(Math.floor(t), N - 1)
    return table[i] + (table[i + 1] - table[i]) * (t - i)
  }
}

/**
 * The whole curve per channel: parametric, then RGB, then the channel's own curve.
 * @param curve - The tone curve.
 * @returns Red, green and blue as functions of input 0..1.
 */
export function composeToneCurve(
  curve: ToneCurve
): [(x: number) => number, (x: number) => number, (x: number) => number] {
  const param = parametricCurve(curve)
  const rgb = pointCurve(curve.rgb)
  return (["red", "green", "blue"] as const).map(ch => {
    const own = pointCurve(curve[ch])
    return (x: number) => own(rgb(param(x)))
  }) as [(x: number) => number, (x: number) => number, (x: number) => number]
}

/**
 * The curve baked for the render passes: CURVE_SAMPLES entries of (r, g, b, 0) at inputs i / (CURVE_SAMPLES - 1),
 * read with linear interpolation. Null when the curve does nothing, so an unedited photo renders exactly as before.
 * @param curve - The tone curve.
 * @returns The table, or null.
 */
export function toneCurveTable(curve: ToneCurve): Float32Array | null {
  if (isToneCurveIdentity(curve)) return null
  const [r, g, b] = composeToneCurve(curve)
  const out = new Float32Array(CURVE_SAMPLES * 4)
  for (let i = 0; i < CURVE_SAMPLES; i++) {
    const x = i / (CURVE_SAMPLES - 1)
    out.set([r(x), g(x), b(x), 0], i * 4)
  }
  return out
}

/**
 * Looks one channel value up in a baked table, the same way the shaders do.
 * @param table - The table from toneCurveTable.
 * @param channel - 0 red, 1 green, 2 blue.
 * @param v - The value, 0..1 (clamped).
 * @returns The curved value.
 */
export function sampleToneCurve(table: Float32Array, channel: number, v: number): number {
  const t = clamp(v, 0, 1) * (CURVE_SAMPLES - 1)
  const i = Math.min(Math.floor(t), CURVE_SAMPLES - 2)
  const a = table[i * 4 + channel]
  return a + (table[(i + 1) * 4 + channel] - a) * (t - i)
}
