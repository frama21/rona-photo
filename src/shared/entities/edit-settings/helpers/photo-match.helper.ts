import type { EditSettings, PhotoMatch } from "../types/edit-settings.types"

/**
 * Whether a value is a number inside a range.
 * @param v - The value.
 * @param min - Lower bound.
 * @param max - Upper bound.
 * @returns True for a finite number in range.
 */
function inRange(v: unknown, min: number, max: number): v is number {
  return typeof v === "number" && Number.isFinite(v) && v >= min && v <= max
}

/**
 * A stored photo match, validated: a sidecar or an old database is untrusted, and these numbers reach the GPU.
 * @param value - The stored value (untrusted shape).
 * @returns The match, or undefined when anything is missing or out of range.
 */
export function readPhotoMatch(value: unknown): PhotoMatch | undefined {
  const m = value as Partial<PhotoMatch> | null | undefined
  if (!m || typeof m !== "object" || !m.curve || !Array.isArray(m.sectors) || m.sectors.length > 2)
    return undefined
  const { contrast, pivot, white } = m.curve
  if (!inRange(contrast, 0.6, 3) || !inRange(pivot, 0.2, 1.5) || !inRange(white, 0.9, 2)) return undefined
  if (!inRange(m.saturation, 0.4, 1.8)) return undefined
  for (const s of m.sectors) {
    if (!s || !inRange(s.center, 0, 360) || !inRange(s.width, 15, 90)) return undefined
    if (!inRange(s.hueShift, -40, 40) || !inRange(s.saturation, 0.4, 1.8)) return undefined
  }
  return {
    curve: { contrast, pivot, white },
    saturation: m.saturation,
    sectors: m.sectors.map(s => ({
      center: s.center,
      width: s.width,
      hueShift: s.hueShift,
      saturation: s.saturation
    }))
  }
}

/**
 * Settings that replace a photo's settings (a reset, a preset, Auto, a sync or paste, a history step or snapshot) with
 * that photo's own colour match (ADR-0032) carried over. The match is the photo's camera look, not an edit: nothing a
 * user resets or applies may drop it, and a match from another photo or an untrusted preset must not land on this one.
 * @param next - The new settings (mutated in place).
 * @param own - The photo's settings before the change, whose match it keeps.
 * @returns `next`.
 */
export function keepPhotoMatch(next: EditSettings, own: EditSettings): EditSettings {
  if (!next.cameraProfile) return next // a partial or foreign shape: nothing to carry the match on
  const match = own.cameraProfile?.match
  if (match)
    next.cameraProfile = { ...next.cameraProfile, match: readPhotoMatch(match) } // a copy, also of a draft
  else if (next.cameraProfile.match) {
    const { match: _foreign, ...profile } = next.cameraProfile
    void _foreign
    next.cameraProfile = profile
  }
  return next
}
