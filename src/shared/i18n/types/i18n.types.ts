/** A locale the user can pick. `pseudo` exists only in development builds. */
export type Locale = "en" | "id"
export type LocaleOrPseudo = Locale | "pseudo"

/**
 * Every catalogue part (shared, app, each module's `i18n/en.ts`) adds itself here with `declare module`, so shared code
 * can type keys without importing any module (ADR-0020). App/i18n merges the parts at runtime.
 */
// eslint-disable-next-line @typescript-eslint/no-empty-object-type -- filled by declaration merging
export interface MessageCatalog {}

/** Any key of any catalogue part. */
export type MessageKey = {
  [Part in keyof MessageCatalog]: keyof MessageCatalog[Part] & string
}[keyof MessageCatalog]

/** A whole locale: every key, merged from the parts. */
export type Catalogue = Record<MessageKey, string>

export const LOCALES: readonly Locale[] = ["en", "id"]
