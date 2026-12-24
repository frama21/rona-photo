import { hydrateEditSettings } from "@/core/entities/edit-settings"

/**
 * EditSettings fields added after v1.3.0 (ADR-0008 amendment). v1.3.0 drops unknown fields on hydrate, so each
 * has its own rollback test and is left out of the live-vs-frozen equality.
 */
export const POST_V130_SETTINGS_FIELDS = ["cameraProfile", "toneCurve"] as const

/**
 * ImageRecord fields added after v1.3.0 (same amendment): optional, ignored by v1.3.0 and carried along by it.
 */
export const POST_V130_RECORD_FIELDS = ["fromEmbeddedPreview", "tiffManaged"] as const

/**
 * The live hydrate restricted to the v1.3.0 fields.
 * @param stored - Stored settings (untrusted shape).
 * @returns The hydrated settings without the post-v1.3.0 fields.
 */
export function liveSettingsV130(stored: unknown): unknown {
  const out = { ...(hydrateEditSettings(stored) as unknown as Record<string, unknown>) }
  for (const key of POST_V130_SETTINGS_FIELDS) delete out[key]
  // Nested additions: colorGrading.global (the Global wheel, 2.12).
  const grading = { ...(out.colorGrading as Record<string, unknown>) }
  delete grading.global
  out.colorGrading = grading
  return out
}
