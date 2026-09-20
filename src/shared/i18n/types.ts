import type { en } from "./locales/en"

/** A locale the user can pick. `pseudo` exists only in development builds. */
export type Locale = "en" | "id"
export type LocaleOrPseudo = Locale | "pseudo"
export type MessageKey = keyof typeof en

export const LOCALES: readonly Locale[] = ["en", "id"]
