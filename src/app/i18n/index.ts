/** Catalogue loaders for the i18n runtime (ADR-0007, ADR-0020): each locale is its own lazily loaded chunk. */
import type { Catalogue, I18nSetup, Locale } from "@/shared/i18n"
import { i18nConfig } from "@/app/config/i18n.config"

export const catalogues: Record<Locale, () => Promise<Catalogue>> = {
  en: () => import("./catalogues/en").then(m => m.en),
  id: () => import("./catalogues/id").then(m => m.id)
}

/** What `registerCatalogues` takes: the app's locale config plus the loaders above. */
export const i18nSetup: I18nSetup = { ...i18nConfig, loaders: catalogues }
