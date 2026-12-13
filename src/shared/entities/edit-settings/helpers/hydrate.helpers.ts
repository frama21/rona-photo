/**
 * Forward-migration for persisted EditSettings.
 *
 * A project DB written by an older build predates any field added since — and
 * a missing number reaches the GPU as `undefined`, which `gl.uniform1f` turns
 * into NaN and NaN poisons the whole pass (a black or unchanged frame with no
 * error anywhere). Rather than defend at every read site, every settings object
 * loaded from disk is merged onto a fresh default here, so new fields always
 * arrive with their default and unknown legacy fields are dropped.
 */
import { createDefaultEditSettings } from "./defaults.helpers"
import type { EditSettings } from "../types/edit-settings.types"
import { clampEditSettings } from "./clamp-settings.helpers"
import { readPhotoMatch } from "./photo-match.helpers"

/**
 * Whether a value is a plain object (not null, not an array).
 * @param v - The value.
 * @returns True for a plain object.
 */
function isPlainObject(v: unknown): v is Record<string, unknown> {
  return typeof v === "object" && v !== null && !Array.isArray(v)
}

/**
 * Deep-merges stored values onto defaults: objects recursively, arrays and scalars replaced, and a non-finite number never replaces a finite default.
 * @param base - The defaults.
 * @param stored - The stored value (untrusted shape).
 * @returns The merged value, shaped like `base`.
 */
function mergeOnto<T>(base: T, stored: unknown): T {
  if (!isPlainObject(base) || !isPlainObject(stored)) {
    // Arrays and scalars are taken wholesale — a stored crop rect or retouch
    // list replaces the default; anything absent keeps it.
    if (stored === undefined) return base
    // A number field must stay finite: a NaN/Infinity/wrong-type value from an
    // older DB or an imported .rona.json/.xmp sidecar otherwise reaches
    // gl.uniform1f and poisons the whole pass (a black/unchanged frame, no error).
    // Coerce; fall back to the default when it isn't a finite number.
    if (typeof base === "number") {
      const n = Number(stored)
      return (Number.isFinite(n) ? n : base) as T
    }
    return stored as T
  }
  const out: Record<string, unknown> = {}
  for (const key of Object.keys(base)) {
    out[key] = mergeOnto((base as Record<string, unknown>)[key], stored[key])
  }
  return out as T
}

/**
 * Returns a complete EditSettings, filling anything the stored copy lacks.
 * @param stored - The stored settings (untrusted shape).
 * @returns Complete, clamped settings.
 */
export function hydrateEditSettings(stored: unknown): EditSettings {
  // finite by construction (mergeOnto), then inside each slider's range
  const settings = mergeOnto(createDefaultEditSettings(), stored)
  // Optional, so not in the defaults (mergeOnto would drop it): carried over only when it validates.
  const match = readPhotoMatch((stored as { cameraProfile?: { match?: unknown } } | null)?.cameraProfile?.match)
  if (match) settings.cameraProfile.match = match
  return clampEditSettings(settings)
}
