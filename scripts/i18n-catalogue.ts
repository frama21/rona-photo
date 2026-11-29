// The message catalogue is split into parts (ADR-0020): src/shared/i18n/locales, src/app/i18n/messages and each
// module's i18n/ folder. The guards read every part of a locale as one text, as they once read locales/<locale>.ts.
import { readdirSync, readFileSync, statSync } from "node:fs"
import { join } from "node:path"

/** A catalogue part (or the app/i18n aggregator, which declares no keys itself). */
export const CATALOGUE_FILE = /\/i18n\/(?:locales\/|messages\/)?(?:en|id)\.ts$/

/**
 * Every TypeScript file below a directory.
 * @param dir - The directory.
 * @param out - Accumulator.
 * @returns The file paths.
 */
function walk(dir: string, out: string[] = []): string[] {
  for (const name of readdirSync(dir)) {
    const p = join(dir, name)
    if (statSync(p).isDirectory()) walk(p, out)
    else if (/\.tsx?$/.test(name)) out.push(p)
  }
  return out
}

/**
 * The catalogue part files of a locale, in a stable order.
 * @param locale - `en` or `id`.
 * @returns Their paths.
 */
export function catalogueFiles(locale: string): string[] {
  return walk("src")
    .filter(f => CATALOGUE_FILE.test(f) && f.endsWith(`/${locale}.ts`))
    .sort((a, b) => (a < b ? -1 : Number(a > b)))
}

/**
 * Every part of a locale's catalogue as one text.
 * @param locale - `en` or `id`.
 * @returns The concatenated sources.
 */
export function catalogueSource(locale: string): string {
  return catalogueFiles(locale)
    .map(f => readFileSync(f, "utf8"))
    .join("\n")
}
