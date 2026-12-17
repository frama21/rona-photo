/** The optimiser behind the photo match (ADR-0032): parameter ranges, the block error and the minimiser. React-free. */

import type { PhotoMatch } from "@/core/entities/edit-settings"
import { RONA_COLOR } from "@/core/color/profiles/constants"
import { cameraProfileFor, finishPv2 } from "./camera-profile.helpers"
import { deltaE2000, srgbToLab } from "@/core/color/helpers"
import type { Lab, Params } from "@/core/color/profiles/types"

/**
 * Keeps parameters in the ranges `readPhotoMatch` accepts.
 * @param v - The raw parameters.
 * @param sectors - How many sectors are in use (0 or 2).
 * @returns The clamped parameters.
 */
export function clampParams(v: Params, sectors: number): Params {
  /**
   * Limits a value to a range.
   * @param x - The value.
   * @param lo - Lower bound.
   * @param hi - Upper bound.
   * @returns The limited value.
   */
  const c = (x: number, lo: number, hi: number): number => Math.min(hi, Math.max(lo, x))
  const out = [c(v[0], 0.6, 3), c(v[1], 0.2, 1.5), c(v[2], 0.9, 2), c(v[3], 0.4, 1.8)]
  for (let s = 0; s < sectors; s++)
    out.push(
      ((v[4 + s * 4] % 360) + 360) % 360,
      c(v[5 + s * 4], 15, 90),
      c(v[6 + s * 4], -40, 40),
      c(v[7 + s * 4], 0.4, 1.8)
    )
  return out
}

/**
 * Parameters as a match.
 * @param v - The parameters.
 * @returns The match.
 */
export function toMatch(v: Params): PhotoMatch {
  const sectors: PhotoMatch["sectors"] = []
  for (let i = 4; i + 3 < v.length; i += 4)
    sectors.push({ center: v[i], width: v[i + 1], hueShift: v[i + 2], saturation: v[i + 3] })
  return { curve: { contrast: v[0], pivot: v[1], white: v[2] }, saturation: v[3], sectors }
}

/**
 * Mean ΔE2000 between the profile's rendering of some blocks and the preview's colour there.
 * @param ids - The blocks.
 * @param work - Working-space colour per block.
 * @param target - Preview colour per block, in Lab.
 * @param match - The profile refinement, or undefined for the bundled profile.
 * @returns The mean error.
 */
export function meanError(
  ids: number[],
  work: Float64Array,
  target: Lab[],
  match: PhotoMatch | undefined
): number {
  const profile = cameraProfileFor(RONA_COLOR.id, match)
  let sum = 0
  for (const k of ids) {
    const o = finishPv2([work[k * 3], work[k * 3 + 1], work[k * 3 + 2]], profile, 1)
    sum += deltaE2000(srgbToLab(o[0] * 255, o[1] * 255, o[2] * 255), target[k])
  }
  return sum / Math.max(1, ids.length)
}

/**
 * Shrinks every vertex but the best halfway towards it (the last resort of a Nelder–Mead step).
 * @param f - The objective.
 * @param sim - The simplex, best vertex first; updated in place.
 * @param fs - The objective at each vertex; updated in place.
 */
function shrinkSimplex(f: (x: Params) => number, sim: Params[], fs: number[]): void {
  for (let i = 1; i < sim.length; i++) {
    sim[i] = sim[0].map((v, j) => v + 0.5 * (sim[i][j] - v))
    fs[i] = f(sim[i])
  }
}

/**
 * One Nelder–Mead step: replaces the worst vertex by a reflection, expansion or contraction, or shrinks the simplex.
 * @param f - The objective.
 * @param sim - The simplex sorted best first; updated in place.
 * @param fs - The objective at each vertex; updated in place.
 */
function simplexStep(f: (x: Params) => number, sim: Params[], fs: number[]): void {
  const n = sim.length - 1
  const centre = sim[0].map((_, j) => sim.slice(0, n).reduce((a, s) => a + s[j], 0) / n)
  /**
   * A point on the line from the centre through the worst vertex.
   * @param t - Distance along it (negative = mirrored through the centre).
   * @returns The point.
   */
  const along = (t: number): Params => centre.map((v, j) => v + t * (sim[n][j] - v))
  const xr = along(-1)
  const fr = f(xr)
  if (fr < fs[0]) {
    const xe = along(-2)
    const fe = f(xe)
    sim[n] = fe < fr ? xe : xr
    fs[n] = Math.min(fe, fr)
    return
  }
  if (fr < fs[n - 1]) {
    sim[n] = xr
    fs[n] = fr
    return
  }
  const xc = along(fr < fs[n] ? -0.5 : 0.5)
  const fc = f(xc)
  if (fc < Math.min(fr, fs[n])) {
    sim[n] = xc
    fs[n] = fc
  } else {
    shrinkSimplex(f, sim, fs)
  }
}

/**
 * Nelder–Mead minimisation that yields to the event loop as it goes.
 * @param f - The objective.
 * @param x0 - The start.
 * @param step - The initial step per parameter.
 * @param iterations - How many iterations to run.
 * @param tick - Hands the main thread back when it has been held a while.
 * @returns The best point found.
 */
export async function minimise(
  f: (x: Params) => number,
  x0: Params,
  step: number[],
  iterations: number,
  tick: () => Promise<void>
): Promise<Params> {
  let sim: Params[] = [x0, ...x0.map((_, i) => x0.map((v, j) => (j === i ? v + step[i] : v)))]
  let fs = sim.map(f)
  for (let it = 0; it < iterations; it++) {
    const order = fs.map((_, i) => i).sort((a, b) => fs[a] - fs[b])
    sim = order.map(i => sim[i])
    fs = order.map(i => fs[i])
    simplexStep(f, sim, fs)
    await tick()
  }
  return sim[fs.indexOf(Math.min(...fs))]
}
