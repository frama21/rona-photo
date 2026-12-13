import type { Locale } from "./i18n.types"

export type Catalogue = Record<string, string>

/** What the app hands the runtime at start-up: the language list, the fallback and the catalogue loaders. */
export interface I18nSetup {
  locales: readonly Locale[]
  fallback: Locale
  loaders: Record<Locale, () => Promise<Catalogue>>
}
