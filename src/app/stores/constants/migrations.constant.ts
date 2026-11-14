import type { PersistedPrefs } from "@/app/stores/types/migrations.types"
import { withUi } from "../helpers/with-ui.helper"
import { normalizeTheme, normalizeAccent, normalizeLocale } from "@/app/stores/ui.store"

/** The symbol a US keyboard types for Shift+digit, back to the digit. */
const SHIFTED_DIGITS: Record<string, string> = {
  "!": "1",
  "@": "2",
  "#": "3",
  $: "4",
  "%": "5",
  "^": "6",
  "&": "7",
  "*": "8",
  "(": "9",
  ")": "0"
}

export const PREFS_VERSION = 4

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
  },
  // Catalogue shortcuts of the suite (ADR-0039): digit shortcuts are matched by the physical key. A remapped digit gets its
  // `code`, a shifted US symbol ("!" for Shift+1) becomes that digit, and a remap of an action that no longer exists
  // (purple label, remove flag) is dropped.
  3: prefs => {
    const ui = { ...prefs.ui }
    const overrides = ui.shortcutOverrides as Record<string, Record<string, unknown>> | undefined
    if (overrides && typeof overrides === "object") {
      const next: Record<string, Record<string, unknown>> = {}
      for (const [action, binding] of Object.entries(overrides)) {
        if (action === "labelPurple" || action === "flagUnflag") continue
        // v1.x stored bindings as strings ("ctrl+u"); anything that is not a binding object is kept untouched.
        if (!binding || typeof binding !== "object" || typeof binding.key !== "string") {
          next[action] = binding
          continue
        }
        const key = SHIFTED_DIGITS[binding.key] ?? binding.key
        next[action] = /^\d$/.test(key) ? { ...binding, key, code: `Digit${key}` } : binding
      }
      ui.shortcutOverrides = next as typeof ui.shortcutOverrides
    }
    return { ...prefs, ui }
  }
}
