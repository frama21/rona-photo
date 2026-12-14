// The message catalogue is split into parts (ADR-0020): one `locales/{en,id}.ts` next to the code that uses the keys (a
// component folder, a feature, `src/shared`, `src/app`). The guards read every part of a locale as one text.
import { readdirSync, readFileSync, statSync } from "node:fs"
import { join } from "node:path"

/** A catalogue part: a `locales/{en,id}.ts` file anywhere under src (the orchestrator in app/i18n declares no keys itself). */
export const CATALOGUE_FILE = /\/locales\/(?:en|id)\.ts$/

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
