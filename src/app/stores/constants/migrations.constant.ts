import type { PersistedPrefs } from "@/app/stores/types/migrations.types"
import { withUi } from "../helpers/with-ui.helper"
import { normalizeTheme, normalizeAccent, normalizeLocale } from "@/app/stores/ui.store"

export const PREFS_VERSION = 3

export const MIGRATIONS: Record<number, (prefs: PersistedPrefs) => PersistedPrefs> = {
  // v1.x → new identity (SRS-DSN-005): the retired "system" theme becomes dark; the retired "amber" accent (and
  // anything unknown) becomes the default, ember (ADR-0035).
  0: prefs =>
    withUi(prefs, { theme: normalizeTheme(prefs.ui?.theme), accentColor: normalizeAccent(prefs.ui?.accentColor) }),
  // Language (SRS-I18-003): a missing or unsupported locale becomes the browser's.
  1: prefs => withUi(prefs, { locale: normalizeLocale(prefs.ui?.locale) }),
  // The "Interface density" preference was removed; drop the stored value so it never lingers in state.
  2: prefs => {
    const ui = { ...prefs.ui }
    delete ui.density
    return { ...prefs, ui }
  }
}
