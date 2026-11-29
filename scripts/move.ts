/**
 * Restructure codemod (dev-only): `node scripts/move.ts <from> <to> [<from> <to> …] [--dry]`.
 * `git mv`s each path, then rewrites every specifier that pointed into a moved path: `@/…` and the legacy
 * `@app|@features|@shared|@engine` aliases become `@/<new>`, relative specifiers ("./", "../", incl. `vi.mock` and
 * `new URL(…, import.meta.url)`) are recomputed from the new locations, and plain `src/<old>` path strings in
 * scripts, configs and baselines follow the move. Paths are repo-relative, e.g. `src/shared/ui src/shared/components/ui`.
 */
import { execFileSync } from "node:child_process"
import { existsSync, mkdirSync, readdirSync, readFileSync, statSync, writeFileSync } from "node:fs"
import { dirname, join, posix, relative, resolve } from "node:path"

const ROOT = resolve(dirname(new URL(import.meta.url).pathname), "..")
const SKIP = new Set([
  "node_modules",
  "dist",
  "dev-dist",
  "coverage",
  "graphify-out",
  "playwright-report",
  "test-results",
  ".git",
  "training"
])
const CODE = /\.(ts|tsx|mts|mjs|js|css)$/
const TEXT = /\.(ts|tsx|mts|mjs|js|css|json|html)$/
const ALIASES = {
  "@/": "src/",
  "@app/": "src/app/",
  "@features/": "src/features/",
  "@shared/": "src/shared/",
  "@engine/": "src/engine/"
}
const PROBE = ["", ".ts", ".tsx", ".js", ".mjs", "/index.ts", "/index.tsx"]

const args = process.argv.slice(2)
const dry = args.includes("--dry")
const pairs = args.filter(a => a !== "--dry")
if (pairs.length === 0 || pairs.length % 2) {
  console.error("usage: node scripts/move.ts <from> <to> [<from> <to> …] [--dry]")
  process.exit(1)
}
const moves: [string, string][] = []
for (let i = 0; i < pairs.length; i += 2)
  moves.push([pairs[i].replace(/\/$/, ""), pairs[i + 1].replace(/\/$/, "")])

/**
 * Lists repo files (repo-relative, posix) whose name matches `re`.
 * @param re - File-name filter.
 * @returns The matching paths.
 */
function walk(re: RegExp): string[] {
  const out: string[] = []
  /**
   * Collects matching files below `dir`.
   * @param dir - Repo-relative directory ("" for the root).
   */
  const visit = (dir: string): void => {
    for (const name of readdirSync(join(ROOT, dir))) {
      if (SKIP.has(name)) continue
      const rel = dir ? `${dir}/${name}` : name
      if (statSync(join(ROOT, rel)).isDirectory()) visit(rel)
      else if (re.test(name)) out.push(rel)
    }
  }
  visit("")
  return out
}

/**
 * Where an old repo path lives after the moves.
 * @param p - Old repo-relative path.
 * @returns The new path (unchanged when not moved).
 */
function mapPath(p: string): string {
  // Extension-less specifier of a moved file (`…/keyword-tree` → `…/keyword-tree.ts`); checked before directory
  // prefixes so a file moved out of a directory that also moves wins over the directory.
  for (const [from, to] of moves) {
    const ext = from.match(/\.(ts|tsx|js|mjs)$/)?.[0]
    if (ext && `${p}${ext}` === from) return to.slice(0, -ext.length)
  }
  for (const [from, to] of moves) if (p === from || p.startsWith(`${from}/`)) return to + p.slice(from.length)
  // Directory specifier whose index file was moved on its own: `…/store` → `…/store/index.ts` → its new directory.
  for (const [from, to] of moves) {
    const m = from.match(/\/index\.(ts|tsx)$/)
    if (m && from === `${p}${m[0]}` && /\/index\.(ts|tsx)$/.test(to)) return to.slice(0, -m[0].length)
  }
  return p
}

/**
 * Resolves a specifier to the old on-disk path it names, without its probed extension.
 * @param base - Old repo path the specifier is written relative to (a directory).
 * @param spec - The specifier.
 * @returns The resolved stem, or null when it names no existing file.
 */
function resolveStem(base: string, spec: string): string | null {
  const stem = posix.normalize(posix.join(base, spec))
  return PROBE.some(ext => existsSync(join(ROOT, stem + ext))) ? stem : null
}

const files = walk(TEXT)
const edits = new Map()

// A quoted import specifier: an alias or ./ ../ path, or a bare `.`/`..` right after from/import(/mock(.
const PATH_SPEC = String.raw`(?:@(?:app|features|shared|engine)?\/|\.{1,2}\/)[^"'\x60\s]*`
const DOT_SPEC = String.raw`(?<=(?:\bfrom\s+|\bimport\(\s*|\bmock\(\s*)["'\x60])\.{1,2}(?=["'\x60])`
const SPECIFIER = new RegExp(String.raw`(["'\x60])(${PATH_SPEC}|${DOT_SPEC})\1`, "g")

for (const file of files.filter(f => !["scripts/move.ts", "scripts/arch-rules.test.mjs"].includes(f))) {
  const src = readFileSync(join(ROOT, file), "utf8")
  const newFile = mapPath(file)
  let out = src
  if (CODE.test(file)) {
    out = out.replace(SPECIFIER, (whole: string, q: string, spec: string) => {
      const alias = (Object.keys(ALIASES) as (keyof typeof ALIASES)[]).find(a => spec.startsWith(a))
      if (alias) {
        const stem = ALIASES[alias] + spec.slice(alias.length)
        const moved = mapPath(stem)
        return moved === stem ? whole : `${q}@/${moved.slice(4)}${q}`
      }
      const stem = resolveStem(posix.dirname(file), spec)
      if (!stem) return whole
      const moved = mapPath(stem)
      if (moved === stem && newFile === file) return whole
      let rel = posix.relative(posix.dirname(newFile), moved)
      if (!rel.startsWith(".")) rel = `./${rel}`
      return `${q}${rel}${q}`
    })
  }
  // Plain path strings (scripts, configs, baselines, tsconfig includes).
  for (const [from, to] of moves) {
    const escaped = from.replace(/[.*+?^${}()|[\]\\]/g, String.raw`\$&`)
    out = out.replace(new RegExp(String.raw`(^|[^\w/.-])(\./)?${escaped}(?=[/"'\x60\s)*,]|$)`, "gm"), `$1$2${to}`)
  }
  // Regex-escaped path strings in guard scripts (`/^src\/shared\/ui\//`).
  /**
   * Regex-escapes a repo path the way the guard scripts write it.
   * @param p - Repo-relative path.
   * @returns The escaped path.
   */
  const esc = (p: string): string => p.replaceAll(".", String.raw`\.`).replaceAll("/", String.raw`\/`)
  for (const [from, to] of moves) out = out.split(esc(from)).join(esc(to))
  if (out !== src) edits.set(file, out)
}

for (const [from, to] of moves) {
  console.log(`mv ${from} → ${to}`)
  if (dry) continue
  mkdirSync(dirname(join(ROOT, to)), { recursive: true })
  execFileSync("git", ["mv", from, to], { cwd: ROOT, stdio: "inherit" }) // NOSONAR: dev/CI script, git resolved from PATH
}
for (const [file, out] of edits) {
  const target = dry ? file : mapPath(file)
  console.log(`  rewrite ${relative(ROOT, join(ROOT, target))}`)
  if (!dry) writeFileSync(join(ROOT, target), out)
}
console.log(`${edits.size} file(s) rewritten${dry ? " (dry run)" : ""}`)
