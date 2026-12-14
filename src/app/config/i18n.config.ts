import type { I18nSetup } from "@/shared/i18n"

/** The interface languages and the one every missing string falls back to. The shared runtime knows only what it is given. */
export const i18nConfig: Omit<I18nSetup, "loaders"> = { locales: ["en", "id"], fallback: "en" }
