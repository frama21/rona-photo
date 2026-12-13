/**
 * i18n runtime (ADR-0007, SDD §10.3): `t(key, params)` over typed catalogues. English ships in the main chunk (it is
 * the fallback); Indonesian is a separately loaded chunk. The active locale is module state with subscribers, so `t`
 * works from components, store subscribers and engine callbacks alike; React binds to it with `useLocale`.
 */

import { formatMessage } from "../helpers/format.helpers"
import type { Params } from "@/shared/i18n/types/format.types"
import { type Locale, type LocaleOrPseudo, type MessageKey } from "../types/i18n.types"
import type { Catalogue, I18nSetup } from "@/shared/i18n/types/runtime.types"

// Every locale, English included, is its own chunk (SRS-I18-002) so the catalogue never weighs on the initial bundle;
// `setLocale` (awaited before the first render) guarantees English is loaded as the fallback. The loaders come from
// app/i18n, which merges the shared, app and module catalogue parts (ADR-0020); shared code never imports a module.
const catalogues: Partial<Record<Locale, Catalogue>> = {}

let loaders: Partial<Record<Locale, () => Promise<Catalogue>>> = {}
let supported: readonly Locale[] = []
let fallback: Locale = "en"

/**
 * Registers the app's language setup: the supported locales, the fallback and how each locale's merged catalogue
 * loads (app/init, and the test setup).
 * @param setup - Locales, fallback locale and one loader per locale.
 */
export function registerCatalogues(setup: I18nSetup): void {
  supported = setup.locales
  fallback = setup.fallback
  loaders = setup.loaders
}

/**
 * The supported interface languages, as registered by the app.
 * @returns The locales.
 */
export function getLocales(): readonly Locale[] {
  return supported
}

let active: LocaleOrPseudo = "en"
let queue: Promise<void> = Promise.resolve()
/** Loaded on demand: the pseudo-locale is a development tool and must not weigh on the initial bundle. */
let pseudo: ((text: string) => string) | null = null
const listeners = new Set<() => void>()

/**
 * The active interface language.
 * @returns The locale (or `pseudo`).
 */
export function getLocale(): LocaleOrPseudo {
  return active
}

/**
 * Subscribes to language changes.
 * @param listener - Called after every switch.
 * @returns The unsubscribe function.
 */
export function subscribeLocale(listener: () => void): () => void {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

/**
 * Initial locale from `navigator.languages` (SRS-I18-003): Indonesian if the first supported language is `id`.
 * @param languages - The browser's preferred languages.
 * @param locales - The supported locales (default: those registered).
 * @returns The supported locale to start with.
 */
export function detectLocale(
  languages: readonly string[] = typeof navigator === "undefined" ? [] : navigator.languages,
  locales: readonly Locale[] = supported
): Locale {
  for (const tag of languages) {
    const base = tag.toLowerCase().split("-")[0]
    if ((locales as readonly string[]).includes(base)) return base as Locale
  }
  return fallback
}

/**
 * Loads a locale's catalogue (cached). The fallback locale is always present.
 * @param locale - The locale to load.
 */
async function loadLocale(locale: Locale): Promise<void> {
  if (catalogues[locale]) return
  const load = loaders[locale]
  if (!load) throw new Error(`i18n: no catalogue registered for "${locale}" (call registerCatalogues first)`)
  catalogues[locale] = await load()
}

/**
 * Switches the language: the catalogue is loaded first, so the UI never renders keys, then the locale flips, `<html
 * lang>` follows (SRS-I18-004) and subscribers re-render. No reload.
 * @param locale - The language to switch to.
 * @returns A promise that resolves once the new language is active.
 */
export function setLocale(locale: LocaleOrPseudo): Promise<void> {
  // Serialised: two quick switches apply in call order, whichever catalogue loads first.
  queue = queue.then(async () => {
    await Promise.all([
      loadLocale(fallback),
      locale === "pseudo" ? import("../pseudo").then(m => (pseudo = m.pseudo)) : loadLocale(locale)
    ])
    active = locale
    if (typeof document !== "undefined") document.documentElement.lang = locale === "pseudo" ? "en" : locale
    listeners.forEach(l => l())
  })
  return queue
}

/**
 * Translates `key`; falls back to English, then to the key itself, so a missing string is visible but harmless.
 * @param key - The message key.
 * @param params - Values for the message's placeholders.
 * @returns The translated text.
 */
export function t(key: MessageKey, params?: Params): string {
  return translateIn(active, key, params)
}

/**
 * Translates `key` in a given language (what `useT` binds, so the function it returns really depends on the language).
 * @param locale - The language.
 * @param key - The message key.
 * @param params - Values for the message's placeholders.
 * @returns The translated text.
 */
export function translateIn(locale: LocaleOrPseudo, key: MessageKey, params?: Params): string {
  const english = catalogues[fallback]
  if (locale === "pseudo") return pseudo ? pseudo(formatMessage(english?.[key] ?? key, params, "en")) : key
  const template = catalogues[locale]?.[key] ?? english?.[key] ?? key
  return formatMessage(template, params, locale)
}
