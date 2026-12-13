/**
 * Defensive hydration for masks loaded from an untrusted `.rona.json` sidecar.
 *
 * Mask geometry feeds `gl.uniform*` directly (webgl-renderer `setShapeUniforms`)
 * and every mask is expected to carry a full `adjustments` object, so a crafted
 * or malformed sidecar — NaN/Infinity coordinates, an unknown `kind`, a missing
 * `adjustments` — would otherwise inject non-finite uniforms (a poisoned render
 * pass) or throw mid-render. Each entry is coerced onto per-kind defaults and any
 * entry with an unknown kind is dropped. This mirrors the whitelist posture
 * `hydrateEditSettings` already applies to imported EditSettings.
 */

import { createDefaultMaskAdjustments, type MaskAdjustments } from "@/shared/entities/edit-settings"
import type {
  AIMask,
  BrushMask,
  BrushStroke,
  CombineMode,
  LinearMask,
  Mask,
  RadialMask
} from "../types/masks.types"
import {
  MASK_KINDS,
  COMBINE_MODES,
  MAX_MASKS_PER_IMAGE,
  MAX_STROKES,
  MAX_POINTS_PER_STROKE
} from "@/shared/entities/masks/constants/hydrate.constants"

/**
 * A finite number from an untrusted value.
 * @param value - The stored value.
 * @param fallback - Used when it is not a finite number.
 * @returns The number.
 */
function fin(value: unknown, fallback: number): number {
  const n = Number(value)
  return Number.isFinite(n) ? n : fallback
}

/**
 * A boolean from an untrusted value.
 * @param value - The stored value.
 * @param fallback - Used when it is not a boolean.
 * @returns The boolean.
 */
function boolOr(value: unknown, fallback: boolean): boolean {
  return typeof value === "boolean" ? value : fallback
}

/**
 * Mask adjustments from an untrusted value; missing or invalid fields stay neutral.
 * @param stored - The stored adjustments.
 * @returns Complete adjustments.
 */
function hydrateAdjustments(stored: unknown): MaskAdjustments {
  const out = createDefaultMaskAdjustments() as unknown as Record<string, number>
  if (stored !== null && typeof stored === "object") {
    const s = stored as Record<string, unknown>
    for (const key of Object.keys(out)) out[key] = fin(s[key], out[key])
  }
  return out as unknown as MaskAdjustments
}

/**
 * A brush stroke from an untrusted value, with its point count capped.
 * @param raw - The stored stroke.
 * @returns A well-formed stroke.
 */
function hydrateStroke(raw: unknown): BrushStroke {
  const s = (raw !== null && typeof raw === "object" ? raw : {}) as Record<string, unknown>
  const points = Array.isArray(s.points)
    ? s.points.slice(0, MAX_POINTS_PER_STROKE).map(p => {
        const pt = (p !== null && typeof p === "object" ? p : {}) as Record<string, unknown>
        return { x: fin(pt.x, 0), y: fin(pt.y, 0) }
      })
    : []
  return {
    points,
    size: fin(s.size, 0.1),
    feather: fin(s.feather, 50),
    flow: fin(s.flow, 100),
    erase: boolOr(s.erase, false)
  }
}

/**
 * The fields every mask kind shares, from an untrusted entry.
 * @param m - The stored mask.
 * @param makeId - Creates an id when the entry lacks one.
 * @returns The common fields.
 */
function hydrateBase(m: Record<string, unknown>, makeId: () => string) {
  return {
    id: typeof m.id === "string" && m.id.length > 0 ? m.id : makeId(),
    name: typeof m.name === "string" ? m.name : "Mask",
    enabled: boolOr(m.enabled, true),
    invert: boolOr(m.invert, false),
    density: fin(m.density, 100),
    refineExpand: fin(m.refineExpand, 0),
    refineSmooth: fin(m.refineSmooth, 0),
    combineMode: (typeof m.combineMode === "string" && COMBINE_MODES.has(m.combineMode)
      ? m.combineMode
      : "new") as CombineMode,
    adjustments: hydrateAdjustments(m.adjustments)
  }
}

/**
 * Adds the kind-specific fields to a hydrated base.
 * @param kind - A known mask kind.
 * @param m - The stored mask.
 * @param base - The common fields.
 * @returns The complete mask.
 */
function hydrateKind(kind: string, m: Record<string, unknown>, base: ReturnType<typeof hydrateBase>): Mask {
  if (kind === "brush") {
    const strokes = Array.isArray(m.strokes) ? m.strokes.slice(0, MAX_STROKES).map(hydrateStroke) : []
    return { ...base, kind, strokes } satisfies BrushMask
  }
  if (kind === "linear") {
    return {
      ...base,
      kind,
      x0: fin(m.x0, 0.5),
      y0: fin(m.y0, 0.15),
      x1: fin(m.x1, 0.5),
      y1: fin(m.y1, 0.6)
    } satisfies LinearMask
  }
  if (kind === "radial") {
    return {
      ...base,
      kind,
      cx: fin(m.cx, 0.5),
      cy: fin(m.cy, 0.5),
      rx: fin(m.rx, 0.3),
      ry: fin(m.ry, 0.22),
      angle: fin(m.angle, 0),
      feather: fin(m.feather, 50)
    } satisfies RadialMask
  }
  return {
    ...base,
    kind: kind as AIMask["kind"],
    bitmapRef: typeof m.bitmapRef === "string" ? m.bitmapRef : null
  } satisfies AIMask
}

/**
 * Validates and coerces an untrusted `masks` array into well-formed `Mask[]`.
 * `makeId` supplies a fresh id when an entry lacks a usable one (the entity layer
 * stays pure — id generation is injected, as with `createMask`).
 * @param stored - The stored masks (untrusted).
 * @param makeId - Creates an id for entries without one.
 * @returns Well-formed masks, at most the per-image cap.
 */
export function hydrateMasks(stored: unknown, makeId: () => string): Mask[] {
  if (!Array.isArray(stored)) return []
  const masks: Mask[] = []
  // A legitimate sidecar never has more than the panel's cap; slicing before the loop stops a
  // crafted one from declaring a huge mask array to stall rasterization (SRS-NFR-018/013).
  for (const raw of stored.slice(0, MAX_MASKS_PER_IMAGE)) {
    if (raw === null || typeof raw !== "object") continue
    const m = raw as Record<string, unknown>
    const kind = m.kind
    if (typeof kind !== "string" || !MASK_KINDS.has(kind)) continue

    masks.push(hydrateKind(kind, m, hydrateBase(m, makeId)))
  }
  return masks
}
