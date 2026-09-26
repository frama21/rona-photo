/** Catalogue loaders for the i18n runtime (ADR-0007, ADR-0020): each locale is its own lazily loaded chunk. */
import type { Catalogue, Locale } from "@/shared/i18n"

export const catalogues: Record<Locale, () => Promise<Catalogue>> = {
  en: () => import("./en").then(m => m.en),
  id: () => import("./id").then(m => m.id)
}
