import type { PersistedPrefs } from "../types/migrations.types"

/**
 * Returns the preferences with fields merged into their `ui` part.
 * @param prefs - The persisted preferences.
 * @param patch - UI fields to set.
 * @returns The updated preferences.
 */
export const withUi = (prefs: PersistedPrefs, patch: Record<string, unknown>): PersistedPrefs => ({
  ...prefs,
  ui: { ...(prefs.ui ?? {}), ...patch }
})
