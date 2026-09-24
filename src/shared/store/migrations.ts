/**
 * Persisted UI preferences are migrated by a registry keyed by the version they were written at (SRS-DAT-009). Each
 * entry upgrades one version to the next, so an old store walks the whole chain; a store written by a newer build is
 * left alone (the merge step still normalises every value, so a foreign one can never break the UI).
 *
 * v0 is what v1.3.0 wrote (no version at all). Add a step here, and raise `PREFS_VERSION`, whenever a persisted
 * preference changes meaning; never edit an existing step.
 */
import { normalizeAccent, normalizeLocale, normalizeTheme } from "./slices/ui-slice"

export const PREFS_VERSION = 3

export interface PersistedPrefs {
  ui?: Record<string, unknown>
  catalog?: Record<string, unknown>
}

/**
 * Returns the preferences with fields merged into their `ui` part.
 * @param prefs - The persisted preferences.
 * @param patch - UI fields to set.
 * @returns The updated preferences.
 */
const withUi = (prefs: PersistedPrefs, patch: Record<string, unknown>): PersistedPrefs => ({
  ...prefs,
  ui: { ...(prefs.ui ?? {}), ...patch }
})

const MIGRATIONS: Record<number, (prefs: PersistedPrefs) => PersistedPrefs> = {
  // v1.x → new identity (SRS-DSN-005): the retired "system" theme becomes dark; the retired "amber" accent (and
  // anything unknown) becomes the default blue.
  0: prefs =>
    withUi(prefs, { theme: normalizeTheme(prefs.ui?.theme), accentColor: normalizeAccent(prefs.ui?.accentColor) }),
  // Language (SRS-I18-003): a missing or unsupported locale becomes the browser's.
  1: prefs => withUi(prefs, { locale: normalizeLocale(prefs.ui?.locale) }),
  // The "Interface density" preference was removed; drop the stored value so it never lingers in state.
  2: prefs => {
    const ui = { ...(prefs.ui ?? {}) }
    delete ui.density
    return { ...prefs, ui }
  }
}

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
