// i18n catalogue guard (SRS-I18-005): every key exists in both locales, and every key is used. Keys used through a
// template (`t(`language.${l}`)`) count as used by prefix. English is the source: an unused key is dead copy.
import { readdirSync, readFileSync, statSync } from "node:fs"
import { join } from "node:path"
import { CATALOGUE_FILE, catalogueSource } from "./i18n-catalogue.ts"

/**
 * Keys declared in a catalogue file (`"a.b": "…"`).
 * @param source - The catalogue file's text.
 * @returns The keys, in file order.
 */
export function keysOf(source: string): string[] {
  // Keys always contain a dot; `"welcome": typeof en` in a part's `declare module` block is not a key.
  return [...source.matchAll(/^[ \t]*"([^"]+)":/gm)].map(m => m[1]).filter(k => /.\../.test(k))
}

/**
 * Static keys and template prefixes referenced in a source text.
 * @param source - A source file's text.
 * @returns The static keys and the prefixes of template keys.
 */
export function usedIn(source: string): { keys: Set<string>; prefixes: Set<string> } {
  const keys = new Set<string>()
  const prefixes = new Set<string>()
  for (const m of source.matchAll(/\bt\(\s*"([^"]+)"/g)) keys.add(m[1])
  for (const m of source.matchAll(/\bt\(\s*`([^`$]*)\$\{/g)) prefixes.add(m[1])
  for (const m of source.matchAll(/\bt\(\s*`([^`$]+)`/g)) keys.add(m[1])
  // keys held in data (`labelKey: "develop.light.exposure"`) are referenced as plain strings
  for (const m of source.matchAll(/["'`]([a-z][a-z0-9-]*(?:\.[a-z0-9-]+)+)["'`]/g)) keys.add(m[1])
  return { keys, prefixes }
}

/**
 * Keys missing from either catalogue, and keys no source uses.
 * @param en - English keys.
 * @param id - Indonesian keys.
 * @param used - Keys and prefixes referenced in the sources.
 * @returns One message per problem.
 */
export function problems(
  en: string[],
  id: string[],
  used: { keys: Set<string>; prefixes: Set<string> }
): string[] {
  const bad: string[] = []
  const idSet = new Set(id)
  const enSet = new Set(en)
  for (const k of en) if (!idSet.has(k)) bad.push(`"${k}" is in en but not in id`)
  for (const k of id) if (!enSet.has(k)) bad.push(`"${k}" is in id but not in en`)
  for (const k of en)
    if (!used.keys.has(k) && ![...used.prefixes].some(p => k.startsWith(p))) bad.push(`"${k}" is never used`)
  return bad
}

/**
 * Collects every .ts/.tsx file under a directory.
 * @param dir - The directory to walk.
 * @param out - Accumulator for the recursion.
 * @returns The file paths.
 */
function walk(dir: string, out: string[] = []): string[] {
  for (const name of readdirSync(dir)) {
    const p = join(dir, name)
    if (statSync(p).isDirectory()) walk(p, out)
    else if (/\.(ts|tsx)$/.test(name)) out.push(p)
  }
  return out
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const en = keysOf(catalogueSource("en"))
  const id = keysOf(catalogueSource("id"))
  // The parts are spread into one object: a key declared twice would silently shadow the other.
  const dupes = [...new Set(en.filter((k, i) => en.indexOf(k) !== i))]
  if (dupes.length) {
    console.error("FAIL a key is declared in more than one catalogue part\n  " + dupes.join("\n  "))
    process.exit(1)
  }
  const used = { keys: new Set<string>(), prefixes: new Set<string>() }
  for (const f of walk("src")) {
    if (CATALOGUE_FILE.test(f) || f.includes("__tests__") || f.includes("/tests/") || f.startsWith("test/"))
      continue
    const u = usedIn(readFileSync(f, "utf8"))
    u.keys.forEach(k => used.keys.add(k))
    u.prefixes.forEach(p => used.prefixes.add(p))
  }
  const bad = problems(en, id, used)
  console.log(`i18n keys: ${en.length} en, ${id.length} id, ${bad.length} problem(s)`)
  if (bad.length) {
    console.error("FAIL\n  " + bad.join("\n  "))
    process.exit(1)
  }
}
