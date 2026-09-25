/**
 * Message formatting (ADR-0007): `{name}` interpolation and one ICU form, `{count, plural, one {# photo} other {#
 * photos}}`, over `Intl.PluralRules` — the only rules two locales need. Anything else is a bug in the message, and the
 * formatter leaves unknown placeholders visible instead of throwing, so a bad string never blanks a screen.
 */
export type Params = Record<string, string | number>
