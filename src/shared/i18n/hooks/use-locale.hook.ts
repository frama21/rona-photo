import { useCallback, useSyncExternalStore } from "react"
import { getLocale, subscribeLocale, t } from "../services/runtime.service"
import type { LocaleOrPseudo } from "../types/i18n.types"

/**
 * Re-renders the component when the language changes.
 * @returns The active locale.
 */
export function useLocale(): LocaleOrPseudo {
  return useSyncExternalStore(subscribeLocale, getLocale, getLocale)
}

/**
 * `const t = useT()` — the translate function for the current language. Its identity changes with the locale on
 * purpose: the React Compiler memoises JSX on the identities it reads, so a stable `t` would keep serving the old
 * language's strings after a switch.
 * @returns The translate function.
 */
export function useT(): typeof t {
  const locale = useLocale()
  // oxlint-disable-next-line react-hooks/exhaustive-deps -- `locale` is the dependency that must change the identity
  return useCallback<typeof t>((key, params) => t(key, params), [locale])
}
