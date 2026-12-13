/**
 * Persisted UI preferences are migrated by a registry keyed by the version they were written at (SRS-DAT-009). Each
 * entry upgrades one version to the next, so an old store walks the whole chain; a store written by a newer build is
 * left alone (the merge step still normalises every value, so a foreign one can never break the UI).
 *
 * v0 is what v1.3.0 wrote (no version at all). Add a step here, and raise `PREFS_VERSION`, whenever a persisted
 * preference changes meaning; never edit an existing step.
 */

import { PREFS_VERSION, MIGRATIONS } from "@/app/stores/constants/migrations.constants"
import type { PersistedPrefs } from "@/app/stores/types/migrations.types"

/**
 * Upgrades persisted preferences step by step from their stored version to the current one.
 * @param persisted - The stored preferences (untrusted shape).
 * @param fromVersion - The version they were stored with.
 * @returns The preferences in the current shape.
 */
export function migratePrefs(persisted: unknown, fromVersion: number): PersistedPrefs {
  let prefs = (persisted && typeof persisted === "object" ? persisted : {}) as PersistedPrefs
  for (let v = Math.max(0, fromVersion); v < PREFS_VERSION; v++) prefs = MIGRATIONS[v](prefs)
  return prefs
}
