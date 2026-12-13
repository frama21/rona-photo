/**
 * Test-layout codemod (dev-only): `node scripts/move-tests.ts [--dry|--apply]` (default `--dry`).
 *
 * Target layout (rulebook "Structure Base Code Project Frontend ReactJS", section 9):
 *  - `<unit>/tests/unit/X.test.ts(x)`  ->  `<unit>/tests/unit-test/<kind>/X.test.ts(x)` (or `integration-test/`), where
 *    `<unit>` is any folder holding a `tests/unit` dir (module/feature, app, core, shared, shared sub-units).
 *    `__snapshots__/X.test.ts.snap` travels with its test.
 *  - feature-owned Playwright specs `e2e/flows/*.spec.ts`  ->  `<modules|features>/<feature>/tests/e2e-test/`
 *    (table `E2E_FEATURE`; cross-cutting specs, `helpers.ts` and every other `e2e/*` folder stay).
 *  - root `tests/` (setup, factories, store-test-utils, support, fixtures, compat, fuzz, csp test)  ->  `src/test/`.
 *  - config follow-ups (Vitest include/exclude/setup, Playwright flows + mobile-webkit, tsconfig, prettier, sonar, oxlint,
 *    check scripts, package.json `test:unit` / `test:integration` / `test:all`).
 * Every relative specifier / `new URL("./x", import.meta.url)` that pointed at a moved file is recomputed, so it is path-agnostic:
 * it works before and after the `modules` -> `features` rename and the file-name codemod (kind detection reads both
 * `x.store.ts` / `useX.ts` styles). Files are moved with `git mv` (history); the script is idempotent (a second run finds nothing).
 *
 * Kind of a unit test = the kind of its main subject: among the non-test source files it imports, the first whose name matches
 * the test name (`foo.test.ts` ~ `foo.service.ts` / `useFoo.ts`), else the first value import that is not mocked, else the first
 * import. A subject's kind comes from its suffix (`.store`, `.service`, `.hook`/`useX`, `.helper(s)`, `.constant(s)`, `.type(s)`,
 * `.schema(s)`), else its `.tsx` extension (components), else the nearest kind folder, else `helpers`. No imports: `.tsx` ->
 * components, otherwise helpers.
 *
 * Integration heuristic (any one): (1) the name says flow / integration / journey / wiring; (2) the test renders a component
 * (`render(` from Testing Library) AND drives a store (imports one or calls `getState()` / `setState(`) or an unmocked service;
 * (3) it imports unmocked sources of three or more different kinds among components / hooks / services / stores. The whole list is
 * printed so a person can review it.
 */
import { execFileSync } from "node:child_process"
import {
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  renameSync,
  rmdirSync,
  statSync,
  writeFileSync
} from "node:fs"
import { basename, dirname, join, posix, relative, resolve } from "node:path"
import { fileURLToPath } from "node:url"

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..")
const SKIP = new Set([
  "node_modules",
  "dist",
  "dev-dist",
  "coverage",
  "graphify-out",
  "playwright-report",
  "test-results",
  ".git"
])
const CODE = /\.(ts|tsx|mts|mjs|js|css)$/
const TEST_FILE = /\.test\.(ts|tsx)$/
const PROBE = ["", ".ts", ".tsx", ".js", ".mjs", ".json", "/index.ts", "/index.tsx"]
const KINDS = ["components", "hooks", "services", "schemas", "helpers", "stores", "constants", "types"] as const
type Kind = (typeof KINDS)[number]
const FEATURE_ROOTS = ["src/features", "src/features"]

/**
 * Feature-owned specs in `e2e/flows`: spec file name (without `.spec.ts`) -> feature folder name (compared ignoring case and
 * dashes, so `preset-sync` and `presetSync` both match). Everything not listed stays in `e2e/flows` (cross-cutting).
 */
const E2E_FEATURE: Record<string, string> = {
  crop: "develop",
  "develop-mobile": "develop",
  "develop-motion": "develop",
  "hot-path": "develop",
  masking: "develop",
  "preview-parity": "develop",
  "profile-preview": "develop",
  "raw-preview-open": "develop",
  sliders: "develop",
  "tone-curve": "develop",
  viewer: "develop",
  "zoom-full-res": "develop",
  diagnostics: "diagnostics",
  "export-dialog": "export",
  "export-parity": "export",
  "export-privacy": "export",
  "export-source": "export",
  "mobile-export": "export",
  "large-folder": "import",
  "xmp-import": "import",
  "catalog-collections": "library",
  metadata: "library",
  "remove-undo": "library",
  "selection-bar": "library",
  "sidebar-touch": "library",
  sidebar: "library",
  "virtual-grid": "library",
  "preset-sync": "preset-sync",
  settings: "settings",
  shortcuts: "shortcuts-help",
  catalog: "suite-workflow"
}

const args = process.argv.slice(2)
const apply = args.includes("--apply")
if (args.some(a => a !== "--apply" && a !== "--dry")) {
  console.error("usage: node scripts/move-tests.ts [--dry|--apply]")
  process.exit(1)
}

/**
 * Lists every repo file (repo-relative, posix), skipping build output and dependencies.
 * @returns The paths.
 */
function listFiles(): string[] {
  const out: string[] = []
  /**
   * Collects the files below one directory.
   * @param dir - Repo-relative directory ("" for the root).
   */
  const visit = (dir: string): void => {
    for (const name of readdirSync(join(ROOT, dir))) {
      if (SKIP.has(name)) continue
      const rel = dir ? `${dir}/${name}` : name
      if (statSync(join(ROOT, rel)).isDirectory()) visit(rel)
      else out.push(rel)
    }
  }
  visit("")
  return out
}

const files = listFiles()
const fileSet = new Set(files)
/**
 * Reads a repo file as text.
 * @param p - Repo-relative path.
 * @returns The text.
 */
const read = (p: string): string => readFileSync(join(ROOT, p), "utf8")
/**
 * Lower-cases and drops everything but letters and digits.
 * @param s - The text.
 * @returns The normalised text.
 */
const norm = (s: string): string => s.toLowerCase().replace(/[^a-z0-9]/g, "")

/**
 * Resolves an import specifier written in `from` to an existing repo file.
 * @param from - Repo-relative file holding the specifier.
 * @param spec - The specifier (`./x`, `../x`, `@/x`).
 * @returns The resolved file and the probe suffix that was added, or null.
 */
function resolveSpec(from: string, spec: string): { file: string; added: string } | null {
  const base = spec.startsWith("@/") ? `src/${spec.slice(2)}` : posix.join(posix.dirname(from), spec)
  for (const p of PROBE) if (fileSet.has(base + p)) return { file: base + p, added: p }
  return null
}

/**
 * Kind folder for a source file (see the header for the rules).
 * @param p - Repo-relative source path.
 * @returns The kind.
 */
function kindOf(p: string): Kind {
  const b = basename(p)
  if (/\.stores?\.tsx?$/.test(b)) return "stores"
  if (/\.services?\.tsx?$/.test(b)) return "services"
  if (/\.hooks?\.tsx?$/.test(b) || /^use[-A-Z]/.test(b)) return "hooks"
  if (/\.helpers?\.tsx?$/.test(b)) return "helpers"
  if (/\.constants?\.tsx?$/.test(b)) return "constants"
  if (/\.types?\.ts$/.test(b)) return "types"
  if (/\.schemas?\.ts$/.test(b)) return "schemas"
  if (b.endsWith(".tsx")) return "components"
  const dirs = posix.dirname(p).split("/").reverse()
  for (const d of dirs) {
    if (d === "ui") return "components"
    if ((KINDS as readonly string[]).includes(d)) return d as Kind
  }
  return "helpers"
}

/**
 * Whether a path is test support / test code rather than a subject under test.
 * @param p - Repo-relative path.
 * @returns True for tests, `src/test` and root `tests`.
 */
const isTestPath = (p: string): boolean => /(^|\/)tests?\//.test(p) || TEST_FILE.test(p) || p.includes("__tests__")

interface Classified {
  kind: Kind
  integration: string | null
  subject: string | null
}

/**
 * Classifies a unit test: kind of its main subject, and whether it is an integration test.
 * @param test - Repo-relative test path.
 * @returns Kind, integration reason (null for unit) and the chosen subject.
 */
function classify(test: string): Classified {
  const text = read(test)
  const mocked = new Set([...text.matchAll(/vi\.(?:mock|doMock)\(\s*["'`]([^"'`]+)["'`]/g)].map(m => m[1]))
  const typeOnly = new Set([...text.matchAll(/import\s+type\s[^"']*["']([^"']+)["']/g)].map(m => m[1]))
  const specs = [...new Set([...text.matchAll(/["'`]((?:\.{1,2}\/|@\/)[^"'`\s]*)["'`]/g)].map(m => m[1]))]
  const subjects = specs.flatMap(s => {
    const r = resolveSpec(test, s)
    return r && !isTestPath(r.file) && /\.(ts|tsx)$/.test(r.file)
      ? [{ file: r.file, mocked: mocked.has(s), type: typeOnly.has(s) }]
      : []
  })
  const stem = norm(basename(test).replace(TEST_FILE, ""))
  /**
   * Whether a source file name matches the test name.
   * @param f - Source path.
   * @returns True on a match.
   */
  const sameName = (f: string): boolean => {
    const s = norm(
      basename(f)
        .replace(/\.(ts|tsx)$/, "")
        .replace(/\.(stores?|services?|hooks?|helpers?|constants?|types?|schemas?)$/, "")
    )
    return s.length >= 3 && (s === stem || stem.includes(s) || s.includes(stem))
  }
  const main =
    subjects.find(s => sameName(s.file) && !s.mocked) ??
    subjects.find(s => !s.mocked && !s.type) ??
    subjects[0] ??
    null
  const kind: Kind = main ? kindOf(main.file) : test.endsWith(".tsx") ? "components" : "helpers"

  const real = subjects.filter(s => !s.mocked && !s.type).map(s => kindOf(s.file))
  const rendersComponent = /@testing-library\/react/.test(text) && /\brender\(/.test(text)
  const drivesStore = real.includes("stores") || /\.(getState|setState)\(/.test(text)
  const drivesService = real.includes("services")
  const several = new Set(real.filter(k => ["components", "hooks", "services", "stores"].includes(k))).size >= 3
  const name = /(^|[-.])(flow|integration|journey|wiring)([-.]|$)/i.test(basename(test))
  const integration = name
    ? "name says flow/integration"
    : rendersComponent && (drivesStore || drivesService)
      ? `renders a component and drives a ${drivesStore ? "store" : "service"}`
      : several
        ? "exercises 3+ kinds of unit together"
        : null
  return { kind, integration, subject: main?.file ?? null }
}

/** One planned move. */
interface Move {
  from: string
  to: string
}
const moves: Move[] = []
const notes: string[] = []
const report = {
  unit: {} as Record<string, number>,
  integration: [] as string[],
  fallback: [] as string[],
  e2e: [] as string[],
  stay: [] as string[]
}

// 1. unit / integration tests: <unit>/tests/unit/**
for (const f of files) {
  const m = /^(src\/.+?)\/tests\/unit\/(.+)$/.exec(f)
  if (!m) continue
  const [, unit, inner] = m
  const stripSnap = inner.replace(/__snapshots__\/(.+)\.snap$/, "$1")
  const isSnap = stripSnap !== inner
  const testRel = isSnap ? posix.join(posix.dirname(posix.dirname(inner)), stripSnap) : inner
  const testPath = `${unit}/tests/unit/${testRel}`
  if (!isSnap && !TEST_FILE.test(f)) {
    notes.push(`not a test, left in place: ${f}`)
    continue
  }
  if (isSnap && !fileSet.has(testPath)) {
    notes.push(`orphan snapshot, left in place: ${f}`)
    continue
  }
  const c = classify(testPath)
  const group = c.integration ? "integration-test" : "unit-test"
  const dest = c.integration ? `${unit}/tests/${group}/${inner}` : `${unit}/tests/${group}/${c.kind}/${inner}`
  moves.push({ from: f, to: dest })
  if (!isSnap) {
    if (c.integration) report.integration.push(`${testPath}  [${c.integration}]`)
    else report.unit[c.kind] = (report.unit[c.kind] ?? 0) + 1
    if (!c.subject) report.fallback.push(`${testPath} -> ${c.kind} (no source import)`)
  }
}

// 2. root tests/ -> src/test/ (tests/unit/*.test.ts -> src/test/unit-test/helpers/)
for (const f of files) {
  if (!f.startsWith("tests/")) continue
  const unit = /^tests\/unit\/(.+)$/.exec(f)
  moves.push({ from: f, to: unit ? `src/test/unit-test/helpers/${unit[1]}` : `src/test/${f.slice(6)}` })
}

// 3. feature-owned Playwright specs
const featureDirs = FEATURE_ROOTS.flatMap(r =>
  existsSync(join(ROOT, r))
    ? readdirSync(join(ROOT, r), { withFileTypes: true })
        .filter(e => e.isDirectory())
        .map(e => `${r}/${e.name}`)
    : []
)
for (const f of files) {
  const m = /^e2e\/flows\/([^/]+)\.spec\.ts$/.exec(f)
  if (!m) continue
  const want = E2E_FEATURE[m[1]]
  const dir = want ? featureDirs.find(d => norm(basename(d)) === norm(want)) : undefined
  if (dir) {
    moves.push({ from: f, to: `${dir}/tests/e2e-test/${m[1]}.spec.ts` })
    report.e2e.push(`${m[1]}.spec.ts -> ${basename(dir)}`)
  } else {
    report.stay.push(m[1] + (want ? `  (feature "${want}" not found!)` : ""))
  }
}

const moveMap = new Map(moves.map(m => [m.from, m.to]))
/**
 * New path of a file (itself when it does not move).
 * @param p - Old repo-relative path.
 * @returns The new path.
 */
const mapPath = (p: string): string => moveMap.get(p) ?? p

/**
 * Recomputes every relative specifier / path string of a file after the moves, and rewrites `tests/<support>` references.
 * @param old - Old repo-relative path of the file.
 * @returns The new content.
 */
function rewrite(old: string): string {
  const text = read(old)
  const nw = mapPath(old)
  let out = text.replace(/(["'`])((?:\.{1,2}\/|@\/)[^"'`\n]*)\1/g, (all, q: string, spec: string) => {
    const r = resolveSpec(old, spec)
    if (!r) return all
    const target = mapPath(r.file)
    if (target === r.file && nw === old) return all
    if (spec.startsWith("@/")) {
      if (!target.startsWith("src/")) return all
      return `${q}@/${target.slice(4, target.length - (spec.endsWith(r.added) ? 0 : r.added.length))}${q}`
    }
    let rel = posix.relative(posix.dirname(nw), target)
    if (r.added && !spec.endsWith(r.added)) rel = rel.slice(0, rel.length - r.added.length)
    return `${q}${rel.startsWith(".") ? rel : "./" + rel}${q}`
  })
  if (CODE.test(old))
    out = out.replace(
      /(?<![\w/.-])tests\/(compat|fixtures|support|fuzz|factories|store-test-utils|setup|csp-snapshot)/g,
      "src/test/$1"
    )
  return out
}

interface Edit {
  file: string
  label: string
  change: (text: string) => string
}
/**
 * Replaces an exact string, failing loudly when it is missing (the config drifted).
 * @param from - Text to find.
 * @param to - Replacement.
 * @returns A text transformer; already-applied text (contains `to`) is returned unchanged.
 */
const sub =
  (from: string | RegExp, to: string) =>
  (t: string): string => {
    const hit = typeof from === "string" ? t.includes(from) : from.test(t)
    if (!hit)
      return t.includes(to)
        ? t
        : (() => {
            throw new Error(`pattern not found: ${String(from).slice(0, 70)}`)
          })()
    return typeof from === "string" ? t.replace(from, () => to) : t.replace(from, to)
  }
/**
 * Composes text transformers left to right.
 * @param fns - The transformers.
 * @returns One transformer.
 */
const chain =
  (...fns: ((t: string) => string)[]) =>
  (t: string): string =>
    fns.reduce((a, f) => f(a), t)

const FLOW_MATCH = `testDir: ".",
      testMatch: ["e2e/flows/**/*.spec.ts", "src/**/tests/e2e-test/**/*.spec.ts"],`
const edits: Edit[] = [
  {
    file: "vitest.config.ts",
    label: "setup file, include (unit-test, integration-test, src/test), exclude e2e-test, coverage",
    change: chain(
      sub('"./tests/setup.ts"', '"./src/test/setup.ts"'),
      sub(
        /\/\/ `__tests__` is the old layout[^\n]*\n\s*include: \[[^\]]*\],/,
        `// Unit and integration tests live in <unit>/tests/{unit-test,integration-test}; shared setup in src/test. E2E specs never run here.
    include: [
      "src/**/tests/{unit-test,integration-test}/**/*.test.{ts,tsx}",
      "src/test/**/*.test.{ts,tsx}",
      "mcp/**/*.test.ts"
    ],`
      ),
      sub('"**/tests/e2e/**"', '"**/e2e-test/**"'),
      sub('        "tests/**",\n', '        "src/test/**",\n')
    )
  },
  {
    file: "playwright.config.ts",
    label: "drop the empty modules project; flows + mobile-webkit also match src/**/tests/e2e-test",
    change: chain(
      sub(/\n {4}\/\/ Module-local E2E specs[^\n]*\n {4}\{\n {6}name: "modules",[\s\S]*?\n {4}\},/, ""),
      sub(
        'testMatch: "flows/**/*.spec.ts",',
        `// Cross-cutting journeys in e2e/flows plus the feature-owned specs in <feature>/tests/e2e-test.\n      ${FLOW_MATCH}`
      ),
      sub(
        'testMatch: "flows/mobile-*.spec.ts",',
        'testDir: ".",\n      testMatch: ["e2e/flows/mobile-*.spec.ts", "src/**/tests/e2e-test/**/mobile-*.spec.ts"],'
      )
    )
  },
  {
    file: "tsconfig.app.json",
    label: "src/test replaces tests; e2e-test specs are Playwright, not app code",
    change: sub('"include": ["src", "tests"]', '"include": ["src"],\n  "exclude": ["src/**/tests/e2e-test/**"]')
  },
  {
    file: ".prettierignore",
    label: "compat snapshots",
    change: sub("tests/compat/snapshots", "src/test/compat/snapshots")
  },
  {
    file: "sonar-project.properties",
    label: "sonar test dirs",
    change: chain(
      sub("sonar.tests=src,e2e,tests", "sonar.tests=src,e2e"),
      sub(",tests/**/*.ts", ",src/test/**/*.ts,src/**/tests/**/*.ts")
    )
  },
  { file: ".oxlintrc.json", label: "test override for src/test", change: sub('"tests/**"', '"src/test/**"') },
  {
    file: "scripts/check-i18n-literals.ts",
    label: "src/test is test code",
    change: sub("/^tests\\//,", "/^src\\/test\\//,")
  },
  {
    file: "scripts/check-tokens.ts",
    label: "src/test is test code",
    change: sub("/^tests\\//,", "/^src\\/test\\//,")
  },
  {
    file: "scripts/check-i18n-keys.ts",
    label: "src/test is test code",
    change: sub('f.includes("/tests/")', 'f.includes("/tests/") || f.startsWith("test/")')
  },
  {
    file: "scripts/check-layout.ts",
    label: "src/test is an allowed top-level dir",
    change: sub(/(export const TOP_LEVEL = \[[^\]]*?)\]/, '$1, "test"]')
  },
  {
    file: "scripts/split.ts",
    label: "no root tests dir",
    change: sub('["src", "tests", "e2e"]', '["src", "e2e"]')
  },
  {
    file: "package.json",
    label: "test:unit, test:integration, test:all",
    change: sub(
      '    "test": "vitest run",\n',
      `    "test": "vitest run",
    "test:unit": "vitest run unit-test src/test",
    "test:integration": "vitest run integration-test --passWithNoTests",
    "test:all": "pnpm test && pnpm test:e2e && pnpm test:flows",
`
    )
  }
]

// ---- plan ----
const total = Object.values(report.unit).reduce((a, b) => a + b, 0)
console.log(`move-tests ${apply ? "--apply" : "--dry"}  (${moves.length} file moves)\n`)
console.log(`UNIT TESTS: ${total} -> unit-test/<kind>`)
for (const [k, n] of Object.entries(report.unit).sort()) console.log(`  ${k.padEnd(11)} ${n}`)
console.log(`\nINTEGRATION (${report.integration.length}) -> integration-test/`)
for (const l of report.integration) console.log("  " + l)
if (report.fallback.length) console.log(`\nKIND FALLBACK (no source import)\n  ${report.fallback.join("\n  ")}`)
console.log(`\nE2E feature-owned (${report.e2e.length}) -> <feature>/tests/e2e-test/`)
for (const l of report.e2e) console.log("  " + l)
console.log(`\nE2E stay in e2e/flows (${report.stay.length}): ${report.stay.join(", ")}`)
console.log(`\nROOT tests/ -> src/test/: ${moves.filter(m => m.from.startsWith("tests/")).length} files`)
if (notes.length) console.log(`\nNOTES\n  ${notes.join("\n  ")}`)
console.log("\nCONFIG EDITS")
const edited: { file: string; text: string }[] = []
for (const e of edits) {
  if (!existsSync(join(ROOT, e.file))) {
    console.log(`  ${e.file}: missing, skipped`)
    continue
  }
  try {
    const before = read(e.file)
    const after = e.change(before)
    console.log(`  ${e.file}: ${before === after ? "already up to date" : e.label}`)
    if (before !== after) edited.push({ file: e.file, text: after })
  } catch (err) {
    console.log(`  ${e.file}: FAILED (${(err as Error).message})`)
  }
}

if (apply) {
  // content first (resolution uses the old tree), then moves, then edits
  const content = new Map<string, string>()
  for (const f of files) {
    if (!(CODE.test(f) || /\.(json|html)$/.test(f))) continue
    if (f === "package.json" || f.endsWith("pnpm-lock.yaml")) continue
    const next = rewrite(f)
    if (next !== read(f)) content.set(f, next)
  }
  for (const m of moves) {
    mkdirSync(dirname(join(ROOT, m.to)), { recursive: true })
    try {
      execFileSync("git", ["mv", m.from, m.to], { cwd: ROOT, stdio: "pipe" })
    } catch {
      renameSync(join(ROOT, m.from), join(ROOT, m.to)) // untracked file: plain rename
    }
  }
  for (const m of moves)
    for (let d = dirname(m.from); d !== "." && d !== ""; d = dirname(d))
      try {
        rmdirSync(join(ROOT, d)) // only succeeds when empty
      } catch {
        break
      }
  for (const [f, text] of content) writeFileSync(join(ROOT, mapPath(f)), text)
  for (const e of edited) writeFileSync(join(ROOT, e.file), e.text)
  console.log(
    `\napplied: ${moves.length} moves, ${content.size} files with rewritten paths, ${edited.length} config files`
  )
  const left = relative(ROOT, join(ROOT, "tests"))
  if (existsSync(join(ROOT, left))) console.log(`note: ${left}/ still exists (leftovers, review)`)
}
