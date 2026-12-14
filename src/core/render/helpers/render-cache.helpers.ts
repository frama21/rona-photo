import type { EditSettings } from "@/shared/entities/edit-settings"
import { combineModeOf, type BrushMask, type Mask, type MaskGroup } from "@/shared/entities/masks"
import { MAX_CACHED_COVERAGE, MAX_POOL_SIZES } from "@/core/render/constants"
import type { CoverageSlot, PoolEntry, RenderSet, TileUniforms } from "@/core/render/types"
import { combineCode } from "./gpu-codes.helpers"

/**
 * A brush mask's raster version: changes whenever its strokes do (the brush texture is re-rasterised on it).
 * @param mask - The brush mask.
 * @returns The version string.
 */
export function brushVersion(mask: BrushMask): string {
  return `${mask.strokes.length}:${JSON.stringify(mask.strokes.at(-1)?.points.at(-1) ?? 0)}:${mask.strokes.reduce((n, s) => n + s.points.length, 0)}`
}

/**
 * Finds the pool entry for a key (and makes it the most recently used), or creates it; creating past `max` entries
 * first disposes the least recently used one.
 * @param pool - The entries, most recently used first (mutated).
 * @param key - The entry's key (e.g. `1920x1280`).
 * @param create - Makes the value for a new entry.
 * @param dispose - Frees an evicted value.
 * @param max - How many entries to keep.
 * @returns The entry's value.
 */
export function acquireEntry<E>(
  pool: PoolEntry<E>[],
  key: string,
  create: () => E,
  dispose: (value: E) => void,
  max = MAX_POOL_SIZES
): E {
  const at = pool.findIndex(e => e.key === key)
  if (at >= 0) {
    const [hit] = pool.splice(at, 1)
    pool.unshift(hit)
    return hit.value
  }
  while (pool.length >= max) dispose(pool.pop()!.value)
  const value = create()
  pool.unshift({ key, value })
  return value
}

/**
 * Every target a set owns, cached coverage included.
 * @param set - The render-target set.
 * @returns The targets.
 */
export function setTargets<T>(set: RenderSet<T>): T[] {
  return [
    ...set.targets,
    ...set.blurTargets,
    ...set.coverageTargets,
    ...[...set.coverage.values()].map(s => s.target)
  ]
}

/**
 * Key of everything the geometry pass reads: the geometry, the crop (only when applied), the lens profile and
 * defringe, the tile placement, the covering zoom, the target size and the source version.
 * @param settings - The develop settings.
 * @param applyCrop - Whether the crop is part of this render.
 * @param tu - The tile uniforms.
 * @param cover - The covering zoom (`coverScale`).
 * @param width - Target width.
 * @param height - Target height.
 * @param sourceVersion - Counter bumped on every source texture change.
 * @returns The key.
 */
export function geometryKey(
  settings: EditSettings,
  applyCrop: boolean,
  tu: TileUniforms,
  cover: number,
  width: number,
  height: number,
  sourceVersion: number
): string {
  return JSON.stringify([
    settings.geometry,
    applyCrop ? settings.crop : 0,
    applyCrop,
    settings.lensProfile,
    settings.defringe,
    tu,
    cover,
    width,
    height,
    sourceVersion
  ])
}

/**
 * The components a group's coverage folds in: enabled ones whose AI bitmap (if any) is uploaded.
 * @param group - The mask group.
 * @param hasAi - Whether an AI mask's bitmap is uploaded.
 * @returns The components, in order.
 */
export function coverageSteps(group: MaskGroup, hasAi: (id: string) => boolean): Mask[] {
  return group.components.filter(c => c.enabled && !(c.kind.startsWith("ai-") && !hasAi(c.id)))
}

/**
 * Key of everything a group's coverage depends on: each mask's shape (never its adjustments), the brush raster
 * version, the AI bitmap texture, the combine modes, the tile and the detail scale.
 * @param base - The group's base mask.
 * @param steps - The components that fold in (`coverageSteps`).
 * @param tu - The tile uniforms.
 * @param detailScale - Scale of the detail parameters.
 * @param aiGen - Upload generation of a mask id's AI bitmap texture (changes with every upload), if uploaded.
 * @returns The key.
 */
export function coverageKey(
  base: Mask,
  steps: Mask[],
  tu: TileUniforms,
  detailScale: number,
  aiGen: (id: string) => number | undefined
): string {
  /**
   * The coverage-relevant part of one mask.
   * @param mask - The mask.
   * @returns Its shape fields, raster version and AI generation.
   */
  const part = (mask: Mask): unknown[] => {
    const shape: Record<string, unknown> = { ...mask, combine: combineModeOf(mask) }
    delete shape.adjustments
    delete shape.strokes
    const raster = mask.kind === "brush" ? brushVersion(mask) : 0
    return [shape, raster, mask.kind.startsWith("ai-") ? (aiGen(mask.id) ?? 0) : 0]
  }
  return JSON.stringify([tu, detailScale, [base, ...steps].map(part)])
}

/**
 * A cached coverage target, marked as used this frame.
 * @param cache - The set's coverage cache.
 * @param key - The group's coverage key.
 * @param frame - The current frame number.
 * @returns The target, or undefined on a miss.
 */
export function lookupCoverage<T>(cache: Map<string, CoverageSlot<T>>, key: string, frame: number): T | undefined {
  const slot = cache.get(key)
  if (slot) slot.used = frame
  return slot?.target
}

/**
 * A target to bake a missed group's coverage into: a new one while the cache has room, else the least recently
 * used one NOT used this frame (so a frame never evicts what it still needs). Null when every slot is in use:
 * the caller builds that group uncached, as before.
 * @param cache - The set's coverage cache.
 * @param key - The group's coverage key.
 * @param frame - The current frame number.
 * @param create - Allocates a coverage target.
 * @param max - Slots per set.
 * @returns The target (to be filled by the caller), or null.
 */
export function claimCoverageSlot<T>(
  cache: Map<string, CoverageSlot<T>>,
  key: string,
  frame: number,
  create: () => T,
  max = MAX_CACHED_COVERAGE
): T | null {
  let target: T
  if (cache.size < max) target = create()
  else {
    let victim: [string, CoverageSlot<T>] | undefined
    for (const e of cache) if (e[1].used < frame && (!victim || e[1].used < victim[1].used)) victim = e
    if (!victim) return null
    cache.delete(victim[0])
    target = victim[1].target
  }
  cache.set(key, { target, used: frame })
  return target
}

/**
 * Folds a group's masks into one coverage: the base starts it, each component combines into it. Passes ping-pong
 * between the scratch targets; the last pass writes `dest` when given (so the result lands in the cache directly).
 * @param base - The group's base mask.
 * @param steps - The components that fold in.
 * @param scratch - The two ping-pong targets.
 * @param dest - Where the final pass writes, or null to end in a scratch target.
 * @param pass - Draws one coverage pass: mask, previous coverage, output, combine code.
 * @returns The target holding the group's coverage.
 */
export function foldCoverage<T>(
  base: Mask,
  steps: Mask[],
  scratch: T[],
  dest: T | null,
  pass: (mask: Mask, prev: T, out: T, combine: number) => void
): T {
  let [cur, alt] = scratch
  const last = steps.length - 1
  pass(base, alt, last < 0 && dest ? dest : cur, 0) // the base starts the group ("new")
  if (last < 0 && dest) return dest
  steps.forEach((component, i) => {
    const out = dest && i === last ? dest : alt
    pass(component, cur, out, combineCode(combineModeOf(component)))
    ;[cur, alt] = [out, cur]
  })
  return cur
}
