// One-off codemod: splits the message catalogue parts into `locales/{en,id}.ts` folders next to the code that uses the
// keys, and turns `src/app/i18n/` into the orchestrator that globs and merges them.
//   node scripts/split-locales.ts --dry            report only (parts, sizes, keys that stay put)
//   node scripts/split-locales.ts --apply          write everything (run on a clean tree; `git diff` is the undo)
//   options: --min <n>   smallest part kept (default 5; feature roots, src/shared and src/app are always kept)
// Path-agnostic: parts and units are found by pattern (`src/{modules,features}/*`, `components`/`ui` folders), never by
// a hard-coded feature or file name, so it runs before or after the modules -> features / `.constant` renames.
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs"
import { dirname, join } from "node:path"
import { execFileSync } from "node:child_process"
import { pathToFileURL } from "node:url"

const args = process.argv.slice(2)
const APPLY = args.includes("--apply")
if (!APPLY && !args.includes("--dry")) {
  console.error("usage: node scripts/split-locales.ts --dry | --apply [--min <n>]")
  process.exit(2)
}
const MIN = Number(args[args.indexOf("--min") + 1]) || 5
const SNAPSHOT = "src/test/compat/snapshots/i18n-merged.json"

// ---------------------------------------------------------------------------------------------------------------- fs
/**
 * Every file below a directory, as posix paths relative to the repo root.
 * @param dir - The directory.
 * @param out - Accumulator.
 * @returns The file paths.
 */
function walk(dir: string, out: string[] = []): string[] {
  for (const name of readdirSync(dir)) {
    if (name === "node_modules") continue
    const p = join(dir, name)
    if (statSync(p).isDirectory()) walk(p, out)
    else out.push(p)
  }
  return out
}
/**
 * Reads a file as text.
 * @param p - The path.
 * @returns The text.
 */
const read = (p: string): string => readFileSync(p, "utf8")
/**
 * Writes a file, creating its folder.
 * @param p - The path.
 * @param text - The content.
 */
function write(p: string, text: string): void {
  mkdirSync(dirname(p), { recursive: true })
  writeFileSync(p, text)
}
/**
 * Removes a folder when nothing is left in it.
 * @param dir - The folder.
 */
function rmEmpty(dir: string): void {
  if (existsSync(dir) && readdirSync(dir).length === 0) rmSync(dir, { recursive: true })
}

const ALL = walk("src")
const SRC = ALL.filter(f => /\.tsx?$/.test(f))

// ------------------------------------------------------------------------------------------------- the current parts
interface Part {
  file: string
  locale: "en" | "id"
  /** The unit the part belongs to today: a feature root, `src/shared` or `src/app`. */
  root: string
  /** `[key, source text of the entry (without the trailing comma)]`, in file order. */
  entries: [string, string][]
}
const OLD_PART = /^(.*)\/i18n\/(?:(?:locales|messages)\/)?(en|id)\.ts$/
const PART_DECL = /^export const (?:en|id)(?::\s*Record<keyof typeof en, string>)? = \{$/m
const ENTRY = /^ {2}"((?:[^"\\]|\\.)+)":/

/**
 * Splits a part's object literal into entries, keeping each entry's text byte for byte.
 * @param file - The part's path.
 * @param src - Its source.
 * @returns The entries.
 */
function parseEntries(file: string, src: string): [string, string][] {
  const lines = src.split("\n")
  const start = lines.findIndex(l => PART_DECL.test(l))
  const end = lines.findIndex((l, i) => i > start && (l === "} as const" || l === "}"))
  if (start < 0 || end < 0) throw new Error(`${file}: cannot find the catalogue object`)
  const out: { key: string; lines: string[] }[] = []
  for (const line of lines.slice(start + 1, end)) {
    const m = ENTRY.exec(line)
    if (m) out.push({ key: m[1], lines: [line] })
    else if (out.length > 0) out.at(-1)!.lines.push(line)
    else throw new Error(`${file}: text before the first key: ${line}`)
  }
  return out.map(e => [e.key, e.lines.join("\n").replace(/,$/, "")])
}

const parts: Part[] = ALL.filter(f => OLD_PART.test(f) && PART_DECL.test(read(f)))
  .sort()
  .map(file => {
    const [, root, locale] = OLD_PART.exec(file)!
    return { file, locale: locale as "en" | "id", root, entries: parseEntries(file, read(file)) }
  })
if (parts.length === 0) {
  console.log("no old catalogue parts found (`i18n/{en,id}.ts` with a catalogue object): already split?")
  process.exit(0)
}
const enParts = parts.filter(p => p.locale === "en")
const idParts = parts.filter(p => p.locale === "id")
const textOf = new Map<string, Map<string, string>>() // locale -> key -> entry text
for (const loc of ["en", "id"])
  textOf.set(loc, new Map(parts.filter(p => p.locale === loc).flatMap(p => p.entries)))
const orderOf = new Map<string, number>() // key -> position over all en parts (part order, then file order)
const rootOf = new Map<string, string>() // key -> the unit its part belongs to today
for (const p of enParts)
  for (const [k] of p.entries) {
    if (orderOf.has(k)) throw new Error(`duplicate key across parts: ${k}`)
    orderOf.set(k, orderOf.size)
    rootOf.set(k, p.root)
  }
const keys = [...orderOf.keys()]
for (const p of idParts)
  for (const [k] of p.entries) if (!orderOf.has(k)) throw new Error(`${p.file}: key "${k}" has no English part`)
if (idParts.reduce((n, p) => n + p.entries.length, 0) !== keys.length)
  throw new Error("en and id key counts differ")

// ----------------------------------------------------------------------------------------------- usage of every key
const NOT_SOURCE =
  /(^|\/)(tests?|__tests__|__mocks__)\/|\.(test|spec|stories)\.tsx?$|\.d\.ts$|\/locales\/(en|id)\.ts$|\/i18n\/(?:(?:locales|messages|catalogues)\/)?(en|id)\.ts$|\/shared\/i18n\/pseudo\.ts$/
const used = SRC.filter(f => !NOT_SOURCE.test(f))
const QUOTE = new Set(["'", '"', "`"])
/**
 * Escapes text for a RegExp.
 * @param s - The raw text.
 * @returns The escaped text.
 */
const esc = (s: string): string => s.replace(/[.*+?^${}()|[\]\\]/g, String.raw`\$&`)

/** key -> files with the key as a string literal (`t("k")`, label tables, `labelKey: "k"`). */
const staticSites = new Map<string, Set<string>>()
/** key -> files that build a key from a template or a concatenation (`t(\`a.b.${x}\`)`). */
const dynamicSites = new Map<string, Set<string>>()
/**
 * Records a site for a key.
 * @param m - The map to record in.
 * @param k - The key.
 * @param f - The file.
 */
const add = (m: Map<string, Set<string>>, k: string, f: string): void => {
  if (!m.has(k)) m.set(k, new Set())
  m.get(k)!.add(f)
}
const dynamicPatterns: { re: RegExp; label: string; file: string }[] = []
for (const f of used) {
  const text = read(f)
  for (const k of keys) {
    let i = text.indexOf(k)
    while (i >= 0) {
      if (QUOTE.has(text[i - 1] ?? "") && QUOTE.has(text[i + k.length] ?? "")) {
        add(staticSites, k, f)
        break
      }
      i = text.indexOf(k, i + 1)
    }
  }
  // templates: `prefix.${x}.suffix` -> pattern; the literal part before the first hole must be a real prefix
  for (const m of text.matchAll(/`((?:\\[\s\S]|[^`\\])*\$\{(?:\\[\s\S]|[^`\\])*)`/g)) {
    const segs: string[] = []
    let cur = ""
    let depth = 0
    const body = m[1]
    for (let i = 0; i < body.length; i++) {
      if (depth === 0 && body[i] === "$" && body[i + 1] === "{") {
        segs.push(cur)
        cur = ""
        depth = 1
        i++
      } else if (depth > 0) {
        if (body[i] === "{") depth++
        else if (body[i] === "}") depth--
      } else cur += body[i]
    }
    segs.push(cur)
    if (segs[0].length < 4 || !segs[0].includes(".")) continue
    dynamicPatterns.push({ re: new RegExp(`^${segs.map(esc).join(".+")}$`), label: m[1], file: f })
  }
  // concatenation: "area.part." + x
  for (const m of text.matchAll(/["']([a-z][a-z0-9.-]{3,}[.-])["']\s*\+/g))
    dynamicPatterns.push({ re: new RegExp(`^${esc(m[1])}.+`), label: m[1], file: f })
}
for (const p of dynamicPatterns) for (const k of keys) if (p.re.test(k)) add(dynamicSites, k, p.file)

// ------------------------------------------------------------------------------------------------------------ units
const KIND = new Set([
  "components",
  "ui",
  "constants",
  "constant",
  "types",
  "helpers",
  "hooks",
  "services",
  "stores",
  "store",
  "tests",
  "test",
  "__tests__",
  "lib",
  "utils",
  "assets",
  "styles",
  "state"
])
const tsxDirs = new Set<string>()
for (const f of SRC)
  if (f.endsWith(".tsx")) {
    const segs = f.split("/")
    for (let i = 1; i < segs.length; i++) tsxDirs.add(segs.slice(0, i).join("/"))
  }

/**
 * The units a file belongs to, deepest first, ending with the root unit of its tree (feature root, `src/app`, ...).
 * @param file - The file path.
 * @returns The unit folders.
 */
function unitsOf(file: string): string[] {
  const segs = file.split("/")
  const out: string[] = []
  const feature = segs[1] === "modules" || segs[1] === "features"
  const rootDepth = feature ? 3 : 2 // `src/<modules>/<x>` or `src/<top>`
  for (let d = segs.length - 1; d > rootDepth; d--) {
    const dir = segs.slice(0, d).join("/")
    const last = segs[d - 1]
    if (KIND.has(last)) continue
    // a feature's own units are component folders: below a `components`/`ui` folder and holding .tsx files
    if (feature && !(segs.slice(rootDepth, d - 1).some(s => s === "components" || s === "ui") && tsxDirs.has(dir)))
      continue
    out.push(dir)
  }
  out.push(segs.slice(0, rootDepth).join("/"))
  return out
}
/**
 * Whether a unit is a feature root or a top-level folder (never folded away).
 * @param u - The unit folder.
 * @returns True for a root unit.
 */
const isRootUnit = (u: string): boolean => {
  const segs = u.split("/")
  return segs.length <= (segs[1] === "modules" || segs[1] === "features" ? 3 : 2)
}

/** key -> candidate owner units, deepest first, always ending in `src/shared`. */
const candidates = new Map<string, string[]>()
const pinned: { key: string; why: string }[] = []
for (const k of keys) {
  const sites = [...(staticSites.get(k) ?? [])]
  if (sites.length === 0) {
    pinned.push({ key: k, why: dynamicSites.has(k) ? "dynamic" : "unused" })
    candidates.set(k, [rootOf.get(k)!])
    continue
  }
  const chains = sites.map(unitsOf)
  const common = chains[0].filter(u => chains.every(c => c.includes(u)))
  if (!common.includes("src/shared")) common.push("src/shared")
  candidates.set(k, common)
}
const level = new Map<string, number>() // key -> index into its candidates
for (const k of keys) level.set(k, 0)
/**
 * Keys per current owner unit.
 * @returns Unit to keys.
 */
const countsOf = (): Map<string, string[]> => {
  const m = new Map<string, string[]>()
  for (const k of keys) {
    const u = candidates.get(k)![level.get(k)!]
    if (!m.has(u)) m.set(u, [])
    m.get(u)!.push(k)
  }
  return m
}
for (let changed = true; changed;) {
  changed = false
  for (const [u, ks] of countsOf())
    if (ks.length < MIN && !isRootUnit(u))
      for (const k of ks) {
        level.set(k, level.get(k)! + 1)
        changed = true
      }
}
const owners = countsOf() // unit -> keys (in `keys` order)

// -------------------------------------------------------------------------------------------------------- naming
/**
 * camelCases a path segment.
 * @param s - The segment.
 * @returns The camelCased segment.
 */
const camel = (s: string): string =>
  s.replace(/[-_.\s]+(.)/g, (_, c: string) => c.toUpperCase()).replace(/[^\w$]/g, "")
const used_names = new Map<string, string>()
/**
 * The unique `MessageCatalog` member of a unit.
 * @param unit - The unit folder.
 * @returns A valid identifier derived from the path.
 */
function memberOf(unit: string): string {
  const segs = unit.split("/").slice(1)
  if (segs[0] === "modules" || segs[0] === "features") segs.shift()
  let name = segs
    .filter(s => s !== "components" && s !== "ui")
    .map(camel)
    .join("_")
  if (!name || [...used_names].some(([u, n]) => n === name && u !== unit)) name = segs.map(camel).join("_")
  used_names.set(unit, name)
  return name
}

/**
 * The source of a new part.
 * @param unit - The unit folder.
 * @param locale - `en` or `id`.
 * @param ks - The keys of the part.
 * @returns The file text.
 */
function render(unit: string, locale: "en" | "id", ks: string[]): string {
  const sorted = [...ks].sort((a, b) => orderOf.get(a)! - orderOf.get(b)!)
  const body = sorted.map(k => textOf.get(locale)!.get(k)).join(",\n")
  if (locale === "id")
    return `import type { en } from "./en"

/** Indonesian for the same keys: a missing or extra key fails typecheck (SRS-I18-005). Style: UI/UX §8. */
export const id: Record<keyof typeof en, string> = {
${body}
}
`
  const what = unit.replace(/^src\/(?:modules\/|features\/)?/, "")
  return `/**
 * English messages of \`${what}\`. Keys are \`area.part.name\`, never renamed (ADR-0007); the orchestrator in
 * app/i18n merges every \`locales/en.ts\` and \`MessageCatalog\` types them (ADR-0020).
 */
export const en = {
${body}
} as const

declare module "@/shared/i18n/types/i18n.types" {
  interface MessageCatalog {
    ${memberOf(unit)}: typeof en
  }
}
`
}

// ------------------------------------------------------------------------------------------------------- report
const rows = [...owners].sort((a, b) => b[1].length - a[1].length)
console.log(
  `${keys.length} keys in ${enParts.length} old parts -> ${owners.size} new parts (min ${MIN} keys, roots always kept)`
)
console.log("\nbiggest parts:")
for (const [u, ks] of rows.slice(0, 15)) console.log(`  ${String(ks.length).padStart(4)}  ${u}/locales`)
console.log(
  `\nkept with the current owner: ${pinned.length} (${pinned.filter(p => p.why === "dynamic").length} only reachable dynamically, ${pinned.filter(p => p.why === "unused").length} with no source use)`
)
for (const p of pinned) console.log(`  ${p.why.padEnd(7)} ${p.key}  -> ${rootOf.get(p.key)}`)
console.log(`\ndynamic patterns seen: ${dynamicPatterns.length} (keys matched: ${dynamicSites.size})`)
if (!APPLY) process.exit(0)

// -------------------------------------------------------------------------------------------------------- apply
// 1. snapshot of the merged catalogues from the CURRENT parts (the proof the split changes no key or text)
const merged: Record<string, Record<string, string>> = { en: {}, id: {} }
for (const p of parts) {
  const mod = (await import(pathToFileURL(join(process.cwd(), p.file)).href)) as Record<
    string,
    Record<string, string>
  >
  Object.assign(merged[p.locale], mod[p.locale])
}
/**
 * Sorts an object's keys.
 * @param o - The object.
 * @returns A copy with sorted keys.
 */
const sortObj = (o: Record<string, string>): Record<string, string> =>
  Object.fromEntries(Object.entries(o).sort(([a], [b]) => (a < b ? -1 : Number(a > b))))
write(SNAPSHOT, JSON.stringify({ en: sortObj(merged.en), id: sortObj(merged.id) }, null, 1) + "\n")

// 2. new parts, old parts out
for (const [unit, ks] of owners) {
  write(`${unit}/locales/en.ts`, render(unit, "en", ks))
  write(`${unit}/locales/id.ts`, render(unit, "id", ks))
}
const oldFiles = ALL.filter(f => OLD_PART.test(f))
for (const f of oldFiles) rmSync(f)
for (const f of oldFiles) {
  rmEmpty(dirname(f))
  rmEmpty(dirname(dirname(f)))
}

// 3. the orchestrator (src/app/i18n) and its config
const helperStyle = ALL.some(f => /\.helpers\.ts$/.test(f)) ? "helpers" : "helper"
void helperStyle // no helper file is written: a shared helper would split each locale into two chunks
for (const loc of ["en", "id"] as const) {
  const name = loc === "en" ? "English" : "Indonesian"
  write(
    `src/app/i18n/catalogues/${loc}.ts`,
    `/**
 * The whole ${name} catalogue: every \`locales/${loc}.ts\` part under src/, found by glob and merged into one chunk (loaded
 * through \`catalogues\` in ../index.ts, never imported by a screen). The parts partition the keys; a key declared in two
 * parts throws in development and tests, and \`pnpm check:i18n\` rejects it too.
 */
import type { Catalogue } from "@/shared/i18n"

const parts = import.meta.glob<Record<string, string>>("/src/**/locales/${loc}.ts", { eager: true, import: "${loc}" })

/**
 * Merges the parts in path order.
 * @returns The merged catalogue.
 */
function merge(): Catalogue {
  const out: Record<string, string> = {}
  for (const [file, part] of Object.entries(parts).sort(([a], [b]) => (a < b ? -1 : Number(a > b))))
    for (const [key, text] of Object.entries(part)) {
      if (import.meta.env.DEV && key in out) throw new Error(\`i18n: "\${key}" is declared twice (again in \${file})\`)
      out[key] = text
    }
  return out as Catalogue
}

export const ${loc}: Catalogue = merge()
`
  )
}
write(
  "src/app/i18n/index.ts",
  `/** Catalogue loaders for the i18n runtime (ADR-0007, ADR-0020): each locale is its own lazily loaded chunk. */
import type { Catalogue, I18nSetup, Locale } from "@/shared/i18n"
import { i18nConfig } from "@/app/config/i18n.config"

export const catalogues: Record<Locale, () => Promise<Catalogue>> = {
  en: () => import("./catalogues/en").then(m => m.en),
  id: () => import("./catalogues/id").then(m => m.id)
}

/** What \`registerCatalogues\` takes: the app's locale config plus the loaders above. */
export const i18nSetup: I18nSetup = { ...i18nConfig, loaders: catalogues }
`
)
write(
  "src/app/config/i18n.config.ts",
  `import type { I18nSetup } from "@/shared/i18n"

/** The interface languages and the one every missing string falls back to. The shared runtime knows only what it is given. */
export const i18nConfig: Omit<I18nSetup, "loaders"> = { locales: ["en", "id"], fallback: "en" }
`
)

// 4. code that used the old API (found by content, so renamed files are fine)
/**
 * Applies exact replacements to every source file that contains a marker.
 * @param marker - Text the file must contain.
 * @param edits - `[from, to]` pairs; a string `from` must occur, a RegExp may not.
 */
function patch(marker: string | RegExp, edits: [string | RegExp, string][]): void {
  const files = [...walk("src"), ...walk("tests"), ...walk("scripts")]
    .filter(f => /\.tsx?$/.test(f) && !f.endsWith("split-locales.ts"))
    .filter(f => (typeof marker === "string" ? read(f).includes(marker) : marker.test(read(f))))
  if (files.length === 0) throw new Error(`patch: no file contains ${marker}`)
  for (const f of files) {
    let text = read(f)
    for (const [from, to] of edits) {
      if (typeof from === "string" && !text.includes(from))
        throw new Error(`patch: ${f} lacks ${JSON.stringify(from)}`)
      text = typeof from === "string" ? text.replaceAll(from, to) : text.replace(from, to)
    }
    write(f, text)
  }
}

// runtime: locales, fallback and loaders come from the app at registration
patch("export function registerCatalogues", [
  [/import \{ LOCALES \} from "[^"]*i18n\.constants?"\n/, ""],
  [/import type \{ Catalogue \} from "([^"]*runtime\.types)"/, 'import type { Catalogue, I18nSetup } from "$1"'],
  [
    /\/\*\*\n \* Registers how each locale[\s\S]*?\n\}\n/,
    `/**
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
`
  ],
  [
    "let loaders: Partial<Record<Locale, () => Promise<Catalogue>>> = {}",
    'let loaders: Partial<Record<Locale, () => Promise<Catalogue>>> = {}\nlet supported: readonly Locale[] = []\nlet fallback: Locale = "en"'
  ],
  [
    /\* @param languages - The browser's preferred languages\.\n/,
    "* @param languages - The browser's preferred languages.\n * @param locales - The supported locales (default: those registered).\n"
  ],
  [
    '  languages: readonly string[] = typeof navigator === "undefined" ? [] : navigator.languages\n): Locale {',
    '  languages: readonly string[] = typeof navigator === "undefined" ? [] : navigator.languages,\n  locales: readonly Locale[] = supported\n): Locale {'
  ],
  [
    "if ((LOCALES as readonly string[]).includes(base)) return base as Locale",
    "if ((locales as readonly string[]).includes(base)) return base as Locale"
  ],
  ['  return "en"\n}\n\n/**\n * Loads a locale', "  return fallback\n}\n\n/**\n * Loads a locale"],
  ['loadLocale("en"),', "loadLocale(fallback),"],
  ["const english = catalogues.en", "const english = catalogues[fallback]"],
  ["English is always present.", "The fallback locale is always present."]
])
patch("export type Catalogue = Record<string, string>", [
  [
    "export type Catalogue = Record<string, string>",
    `import type { Locale } from "./i18n.types"

export type Catalogue = Record<string, string>

/** What the app hands the runtime at start-up: the language list, the fallback and the catalogue loaders. */
export interface I18nSetup {
  locales: readonly Locale[]
  fallback: Locale
  loaders: Record<Locale, () => Promise<Catalogue>>
}`
  ]
])
patch("export { LOCALES } from", [
  [/export \{ LOCALES \} from "[^"]*"\n/, ""],
  ["registerCatalogues }", "registerCatalogues, getLocales }"],
  [
    'export { type Catalogue, type Locale, type MessageKey } from "./types/i18n.types"',
    'export { type Catalogue, type Locale, type MessageKey } from "./types/i18n.types"\nexport { type I18nSetup } from "./types/runtime.types"'
  ]
])
for (const f of ALL.filter(f => /shared\/i18n\/constants\/i18n\.constants?\.ts$/.test(f))) {
  rmSync(f)
  rmEmpty(dirname(f))
}
patch(/import \{[^}]*\bLOCALES\b[^}]*\} from "@\/shared\/i18n"/, [
  [/\bLOCALES\.map\b/g as unknown as string, "getLocales().map"],
  [/(import \{[^}]*)\bLOCALES\b/, "$1getLocales"],
  [
    /\(LOCALES as readonly unknown\[\]\)\.includes\(value\) \? \(value as Locale\) : detectLocale\(\)/,
    "(i18nConfig.locales as readonly unknown[]).includes(value) ? (value as Locale) : detectLocale(undefined, i18nConfig.locales)"
  ],
  [/locale: detectLocale\(\),/, "locale: detectLocale(undefined, i18nConfig.locales),"]
])
{
  // the preferences store needs the config import; the settings screen needs nothing else
  const store = ALL.find(f => /stores\/preferences\.store\.ts$/.test(f))!
  let text = read(store).replace(/(import \{[^}]*)\bgetLocales, /, "$1")
  text = text.replace(
    /^(import [^\n]*"@\/shared\/i18n"\n)/m,
    '$1import { i18nConfig } from "@/app/config/i18n.config"\n'
  )
  write(store, text)
}
patch(/registerCatalogues\(/, [
  [
    /const \{ catalogues \} = await import\("@\/app\/i18n"\)/g as unknown as string,
    'const { i18nSetup } = await import("@/app/i18n")'
  ],
  [/registerCatalogues\(catalogues\)/g as unknown as string, "registerCatalogues(i18nSetup)"],
  [
    /registerCatalogues\(\(await import\("@\/app\/i18n"\)\)\.catalogues\)/g as unknown as string,
    'registerCatalogues((await import("@/app/i18n")).i18nSetup)'
  ],
  [
    /import \{ catalogues \} from "(@\/app\/i18n|\.\.\/i18n)"/g as unknown as string,
    'import { i18nSetup } from "$1"'
  ]
])
patch(/from "@\/app\/i18n\/(en|id)"/, [
  [/from "@\/app\/i18n\/(en|id)"/g as unknown as string, 'from "@/app/i18n/catalogues/$1"']
])

// 5. guards that named the old part paths
patch("export const CATALOGUE_FILE", [
  [
    /^\/\/ The message catalogue is split[\s\S]*?\n(?=import)/,
    "// The message catalogue is split into parts (ADR-0020): one `locales/{en,id}.ts` next to the code that uses the keys (a\n// component folder, a feature, `src/shared`, `src/app`). The guards read every part of a locale as one text.\n"
  ],
  [
    /\/\*\* A catalogue part[^\n]*\n/,
    "/** A catalogue part: a `locales/{en,id}.ts` file anywhere under src (the orchestrator in app/i18n declares no keys itself). */\n"
  ],
  [/export const CATALOGUE_FILE = [^\n]*/, "export const CATALOGUE_FILE = /\\/locales\\/(?:en|id)\\.ts$/"]
])
patch("Owner review pack for the Indonesian", [["src/**/i18n", "src/**/locales"]])
patch("the owning i18n/en.ts part", [["the owning i18n/en.ts part", "the owning locales/en.ts part"]])
patch(/\\\/i18n\\\/\(\?:locales\\\/\|messages\\\/\)\?\(\?:en\|id\|pseudo\)\\\.ts\$/, [
  [
    /\\\/i18n\\\/\(\?:locales\\\/\|messages\\\/\)\?\(\?:en\|id\|pseudo\)\\\.ts\$/,
    "\\/i18n\\/catalogues\\/(?:en|id)\\.ts$/,\n  /\\/(?:locales\\/(?:en|id)|i18n\\/pseudo)\\.ts$"
  ]
])
if (existsSync("sonar-project.properties")) {
  const s = read("sonar-project.properties")
  if (!s.includes("src/**/locales/**"))
    write("sonar-project.properties", s.replace("src/**/i18n/**", "src/**/i18n/**,src/**/locales/**"))
}

// 6. permanent tests: no duplicate keys, same key set in both locales, and the one-off proof against the snapshot
const unitTest = "src/app/tests/unit/i18n-catalogues.test.ts"
write(
  unitTest,
  `import { describe, expect, it } from "vitest"
import { en } from "@/app/i18n/catalogues/en"
import { id } from "@/app/i18n/catalogues/id"

/** The orchestrator merges every \`locales/{en,id}.ts\` part found by glob (ADR-0020). */
describe("message catalogue parts", () => {
  const parts = {
    en: import.meta.glob<Record<string, string>>("/src/**/locales/en.ts", { eager: true, import: "en" }),
    id: import.meta.glob<Record<string, string>>("/src/**/locales/id.ts", { eager: true, import: "id" })
  }

  it("has one en and one id part per folder", () => {
    const folder = (f: string): string => f.replace(/\\/(en|id)\\.ts$/, "")
    expect(Object.keys(parts.en).map(folder).sort()).toEqual(Object.keys(parts.id).map(folder).sort())
  })

  it("declares no key twice: the merged size is the sum of the parts", () => {
    for (const [locale, catalogue] of [["en", en], ["id", id]] as const)
      expect(Object.keys(catalogue).length).toBe(
        Object.values(parts[locale]).reduce((n, p) => n + Object.keys(p).length, 0)
      )
  })

  it("has the same keys in en and id", () => {
    expect(Object.keys(id).sort()).toEqual(Object.keys(en).sort())
  })
})
`
)
const proof = "src/test/compat/i18n-split.test.ts"
write(
  proof,
  `import { readFileSync } from "node:fs"
import { describe, expect, it } from "vitest"
import { en } from "@/app/i18n/catalogues/en"
import { id } from "@/app/i18n/catalogues/id"

/**
 * One-off proof for the catalogue split (ADR-0020 B13): the glob-merged catalogues equal the ones merged from the old
 * hand-imported parts. The snapshot is those old catalogues; delete both once the split has shipped (a copy edit
 * would otherwise have to touch the snapshot).
 */
describe("i18n split", () => {
  const snapshot = JSON.parse(readFileSync("${SNAPSHOT}", "utf8")) as Record<
    "en" | "id",
    Record<string, string>
  >
  it("keeps every English key and text", () => expect({ ...en }).toEqual(snapshot.en))
  it("keeps every Indonesian key and text", () => expect({ ...id }).toEqual(snapshot.id))
})
`
)

// 7. the proof inside the script: re-read the new parts and compare with the snapshot
const after: Record<string, Record<string, string>> = { en: {}, id: {} }
for (const unit of owners.keys())
  for (const loc of ["en", "id"]) {
    const mod = (await import(
      `${pathToFileURL(join(process.cwd(), unit, "locales", `${loc}.ts`)).href}?split`
    )) as Record<string, Record<string, string>>
    for (const [k, v] of Object.entries(mod[loc])) {
      if (k in after[loc]) throw new Error(`duplicate key after the split: ${k}`)
      after[loc][k] = v
    }
  }
for (const loc of ["en", "id"])
  if (JSON.stringify(sortObj(after[loc])) !== JSON.stringify(sortObj(merged[loc])))
    throw new Error(`${loc}: merged catalogue differs from the snapshot`)
console.log(
  `\napplied: ${owners.size} parts x 2 locales; merged en and id equal the pre-split snapshot (${keys.length} keys each)`
)
// prettier re-wraps entries to the new key widths (values are untouched; the snapshot test proves it)
const touched = walk("src").filter(f =>
  /\/locales\/(en|id)\.ts$|\/i18n\/|i18n\.config\.ts$|i18n-catalogues\.test\.ts$/.test(f)
)
execFileSync(
  "node_modules/.bin/prettier",
  [
    "--write",
    ...touched,
    proof,
    ...walk("src").filter(f => /preferences\.store\.ts$|AppearanceSection\.tsx$/.test(f)),
    "scripts/i18n-catalogue.ts",
    "scripts/check-i18n-literals.ts",
    "scripts/i18n-review-pack.ts",
    "scripts/separation-rules.ts"
  ],
  { stdio: "ignore" }
)
console.log("next: tsc -b, lint, check:i18n, check:separation, vitest (the one-off proof lives in " + proof + ")")
