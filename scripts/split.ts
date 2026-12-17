/**
 * One-kind-per-file codemod (dev-only, ADR-0021): `node scripts/split.ts <file> [<file> …] [--dry]`.
 * Moves every top-level declaration that does not belong to the file's role into its kind file inside the same unit —
 * constants/<base>.constants.ts, types/<base>.types.ts, helpers/<base>.helpers.ts, hooks/<useName>.ts,
 * services/<base>.service.ts, stores/<base>.store.ts — exports it there, imports it back where it is still used,
 * and rewrites every importer (named imports, re-exports, `export *`) across src/, tests/ and e2e/.
 * Mutable module state (`let`, `new Map()`…) and bare statements are reported, not moved: they need a hand-made store.
 */
import { existsSync, mkdirSync, readdirSync, readFileSync, statSync, writeFileSync } from "node:fs"
import { dirname, join, posix, resolve } from "node:path"
import * as ts from "typescript/unstable/ast"
import { kindsOf, ROLES, roleOf } from "./separation-rules.ts"
import { hasModifier, isTypeOnlyClause, parseSources } from "./ts-parse.ts"

const ROOT = resolve(dirname(new URL(import.meta.url).pathname), "..")
const SCAN = ["src", "e2e"]
const FOLDER: Record<string, string> = {
  constant: "constants",
  type: "types",
  helper: "helpers",
  hook: "hooks",
  service: "services",
  store: "stores"
}
const SUFFIX: Record<string, string> = {
  constant: "constants",
  type: "types",
  helper: "helpers",
  hook: "",
  service: "service",
  store: "store"
}
/**
 * Orders two strings by UTF-16 code units, like the default `sort()`: stable across locales and runtimes.
 * @param a - First string.
 * @param b - Second string.
 * @returns Negative, zero or positive.
 */
const byCode = (a: string, b: string): number => Number(a > b) - Number(a < b)

/** One name an extracted piece of code needs imported. */
interface Need {
  spec: string
  imported: string
  local: string
  typeOnly: boolean
  kind: string
}
/** The bindings one specifier contributes to an import list. */
interface SpecGroup {
  named: Map<string, Need>
  def: string | null
  ns: string | null
}
const PROBE = [".ts", ".tsx", "/index.ts", "/index.tsx"]

const args = process.argv.slice(2)
const dry = args.includes("--dry")
const inputs = args.filter(a => !a.startsWith("--"))
if (!inputs.length) {
  console.error("usage: node scripts/split.ts <file> [<file> …] [--dry]")
  process.exit(1)
}

/**
 * Every TypeScript file to scan for importers.
 * @returns Repo-relative paths.
 */
function allFiles(): string[] {
  const out: string[] = []
  /**
   * Collects files below a directory.
   * @param dir - Repo-relative directory.
   */
  const visit = (dir: string): void => {
    // Sorted: node returns names in order, bun does not.
    for (const name of readdirSync(join(ROOT, dir)).sort(byCode)) {
      if (name === "node_modules") continue
      const rel = `${dir}/${name}`
      if (statSync(join(ROOT, rel)).isDirectory()) visit(rel)
      else if (/\.tsx?$/.test(name)) out.push(rel)
    }
  }
  for (const d of SCAN) if (existsSync(join(ROOT, d))) visit(d)
  // Kind files an earlier input of this run created are importers too (they are not on disk yet).
  for (const f of writes.keys()) if (!out.includes(f)) out.push(f)
  return out
}

/**
 * kebab-case of an identifier (`ImageViewer` → `image-viewer`).
 * @param s - The identifier.
 * @returns The kebab-case name.
 */
const kebab = (s: string): string =>
  s
    .replace(/([a-z0-9])([A-Z])/g, "$1-$2")
    .replace(/([A-Z])([A-Z][a-z])/g, "$1-$2")
    .toLowerCase()
/**
 * A path without its .ts/.tsx extension.
 * @param f - The path.
 * @returns The stem.
 */
const stem = (f: string): string => f.replace(/\.(tsx?)$/, "")

/**
 * The unit folder and base name of a source file (legacy `ui/` and `lib/` folders belong to their parent unit).
 * @param file - Repo-relative path.
 * @returns `{ unit, base }`.
 */
function unitOf(file: string): { unit: string; base: string } {
  let dir = posix.dirname(file)
  // A component's legacy ui/ lib/ api/ folders belong to it; shared/components/ui is itself a unit (the primitives).
  // A file already in a kind folder (helpers/x.helper.ts) splits into its unit's sibling kind folders.
  // A component directly in a module's components/ splits into the module's kind folders.
  // app/stores is the global store's own unit, not a kind folder of app/.
  const legacyFolder = /\/(ui|lib|api)$/.test(dir) && posix.basename(posix.dirname(dir)) !== "components"
  const moduleComponents = /^src\/features\/[^/]+\/(components|pages)$/.test(dir)
  const kindFolder = /\/(constants|types|helpers|hooks|services|stores)$/.test(dir) && dir !== "src/app/stores"
  if (legacyFolder || moduleComponents || kindFolder) dir = posix.dirname(dir)
  const name = posix.basename(stem(file)).replace(/\.(constants?|types|helpers?|hooks?|service|store)$/, "")
  return { unit: dir, base: kebab(name) }
}

/**
 * Resolves an import specifier (alias or relative) written in `from` to a repo path stem, or null for packages.
 * @param from - The importing file.
 * @param spec - The specifier.
 * @returns The target stem (no extension), or null.
 */
function resolveSpec(from: string, spec: string): string | null {
  let p: string
  if (spec.startsWith("@/")) p = "src/" + spec.slice(2)
  else if (spec.startsWith(".")) p = posix.normalize(posix.join(posix.dirname(from), spec))
  else return null
  for (const ext of PROBE) if (existsSync(join(ROOT, p + ext))) return ext.startsWith("/index") ? p + "/index" : p
  return existsSync(join(ROOT, p)) ? stem(p) : p
}

/**
 * The specifier a file should use to import a repo path: `@/…` across units, relative inside the same folder tree.
 * @param from - The importing file.
 * @param target - The target file (repo-relative, with extension).
 * @returns The specifier.
 */
function specFor(from: string, target: string): string {
  const withExt = /\.tsx?$/.test(target) ? target : target + ".ts"
  // Relative from the full file path (with its extension): `types/x.types.ts` → `types.ts` is "../types", not "./".
  const rel = stem(posix.relative(posix.dirname(from), withExt))
  if (withExt.startsWith("src/"))
    return rel.startsWith("..") || !from.startsWith("src/") ? "@/" + stem(withExt).slice(4) : "./" + rel
  return rel.startsWith(".") ? rel : "./" + rel
}

/**
 * Free identifiers a node references (skips property names, object keys and JSX attribute names).
 * @param node - The node.
 * @returns The names.
 */
function referenced(node: ts.Node): Set<string> {
  const names = new Set<string>()
  /**
   * Walks the tree.
   * @param n - Current node.
   */
  const visit = (n: ts.Node): void => {
    if (ts.isIdentifier(n)) {
      const p = n.parent
      const isProp =
        (p && ts.isPropertyAccessExpression(p) && p.name === n) ||
        (p && ts.isPropertyAssignment(p) && p.name === n) ||
        (p && ts.isPropertySignatureDeclaration(p) && p.name === n) ||
        (p && ts.isPropertyDeclaration(p) && p.name === n) ||
        (p && ts.isMethodDeclaration(p) && p.name === n) ||
        (p && ts.isJsxAttribute(p) && p.name === n) ||
        (p && ts.isQualifiedName(p) && p.right === n)
      if (!isProp) names.add(n.text)
    }
    n.forEachChild(visit)
  }
  visit(node)
  return names
}

/**
 * The imports of a source file, by local name.
 * @param sf - The source file.
 * @returns Map local → `{ spec, imported, typeOnly, kind: "named"|"default"|"namespace" }`.
 */
function importsOf(sf: { statements: readonly ts.Statement[] }): Map<string, Omit<Need, "local">> {
  const map = new Map<string, Omit<Need, "local">>()
  for (const st of sf.statements) {
    if (!ts.isImportDeclaration(st) || !st.importClause) continue
    const spec = (st.moduleSpecifier as ts.StringLiteral).text
    const clause = st.importClause
    if (clause.name)
      map.set(clause.name.text, { spec, imported: "default", typeOnly: isTypeOnlyClause(clause), kind: "default" })
    const nb = clause.namedBindings
    if (nb && ts.isNamespaceImport(nb))
      map.set(nb.name.text, { spec, imported: "*", typeOnly: isTypeOnlyClause(clause), kind: "namespace" })
    if (nb && ts.isNamedImports(nb))
      for (const el of nb.elements)
        map.set(el.name.text, {
          spec,
          imported: (el.propertyName ?? el.name).text,
          typeOnly: isTypeOnlyClause(clause) || el.isTypeOnly,
          kind: "named"
        })
  }
  return map
}

/**
 * Renders import lines for a set of needs, grouped by specifier.
 * @param needs - `[{ spec, imported, local, typeOnly, kind }]`.
 * @returns The import statements.
 */
function renderImports(needs: Need[]): string[] {
  const lines: string[] = []
  for (const [spec, g] of groupBySpec(needs)) lines.push(...renderSpecImports(spec, g))
  return lines
}

/**
 * Groups import needs by specifier into default, namespace and named bindings.
 * @param needs - `[{ spec, imported, local, typeOnly, kind }]`.
 * @returns Map of specifier to `{ named, def, ns }`.
 */
function groupBySpec(needs: Need[]): Map<string, SpecGroup> {
  const bySpec = new Map<string, SpecGroup>()
  for (const n of needs) {
    const g: SpecGroup = bySpec.get(n.spec) ?? { named: new Map(), def: null, ns: null }
    if (n.kind === "default") g.def = n.local
    else if (n.kind === "namespace") g.ns = n.local
    else g.named.set(n.local, n)
    bySpec.set(n.spec, g)
  }
  return bySpec
}

/**
 * Renders the import lines for one specifier's group.
 * @param spec - The module specifier.
 * @param g - `{ named, def, ns }` from {@link groupBySpec}.
 * @returns The import statements.
 */
function renderSpecImports(spec: string, g: SpecGroup): string[] {
  const lines: string[] = []
  if (g.ns) lines.push(`import * as ${g.ns} from "${spec}"`)
  const named = [...g.named.values()]
  const allTypes = named.length > 0 && named.every(n => n.typeOnly) && !g.def
  const parts = named.map(n => {
    const s = n.imported === n.local ? n.local : `${n.imported} as ${n.local}`
    return allTypes || !n.typeOnly ? s : `type ${s}`
  })
  if (g.def || parts.length) {
    const braces = parts.length ? "{ " + parts.join(", ") + " }" : null
    lines.push(`import ${allTypes ? "type " : ""}${[g.def, braces].filter(Boolean).join(", ")} from "${spec}"`)
  }
  return lines
}

/**
 * The statement's text with `export` added when missing (keeps its leading comments).
 * @param st - The statement.
 * @param sf - Its source file.
 * @returns The text.
 */
function exported(st: ts.Statement, sf: ts.SourceFile): string {
  const full = st.getFullText(sf).replace(/^\s*\n/, "")
  if (hasModifier(st, ts.SyntaxKind.ExportKeyword)) return full.trim()
  const lead = full.slice(0, full.length - st.getText(sf).length)
  return (lead + "export " + st.getText(sf)).trim()
}

/**
 * Primary role of a `.ts` file without a suffix: the kind the file mostly holds.
 * @param found - Kinds found in the file.
 * @returns The role.
 */
function inferRole(found: Set<string>): string {
  if (found.has("service")) return "service"
  if (found.has("store")) return "store"
  if (found.has("helper")) return "helper"
  if (found.has("hook")) return "hook"
  if (found.has("type") && found.size === 1) return "types"
  return "constant"
}

const writes = new Map() // file → new text
const manual: string[] = []
const trees = new Map<string, ts.SourceFile>()

/**
 * Syntax trees of files, parsing only those whose text is new, all in one compiler process.
 * @param sources - The files and their current text.
 * @returns One tree per file, in order.
 */
async function treesOf(sources: { file: string; text: string }[]): Promise<ts.SourceFile[]> {
  const stale = sources.filter(s => trees.get(s.file)?.text !== s.text)
  ;(await parseSources(stale)).forEach((sf, i) => trees.set(stale[i].file, sf))
  return sources.map(s => trees.get(s.file)!)
}

/**
 * A file's current text, pending writes first.
 * @param f - Repo-relative path.
 * @returns The text, or null when it does not exist.
 */
const read = (f: string): string | null =>
  writes.get(f) ?? (existsSync(join(ROOT, f)) ? readFileSync(join(ROOT, f), "utf8") : null)

const files = inputs.map(f => f.replace(/^\.\//, ""))
// All inputs at once; one that an earlier input rewrote is parsed again.
await treesOf(files.map(file => ({ file, text: read(file)! })))
for (const file of files) {
  const text = read(file)!
  const [sf] = await treesOf([{ file, text }])
  const isTsx = file.endsWith(".tsx")
  const decls = sf.statements.map(st => ({ st, kinds: kindsOf(st, isTsx) }))
  const found = new Set(decls.flatMap(d => d.kinds.map(k => k.kind)))
  let role = roleOf(file)
  if (role === null) {
    console.log(`skip ${file} (exempt)`)
    continue
  }
  if (role === "unclassified") role = inferRole(found)
  const allowed = new Set(ROLES[role === "view" ? "component" : role])
  const { unit, base } = unitOf(file)

  // Decide each statement's destination.
  const moves: { st: ts.Statement; kind: string; names: string[]; target: string }[] = []
  for (const { st, kinds } of decls) {
    if (!kinds.length) continue
    const kind = kinds[0].kind
    if (kinds.some(k => k.kind !== kind)) {
      manual.push(`${file}: mixed declaration list (${kinds.map(k => k.name).join(", ")})`)
      continue
    }
    if (allowed.has(kind)) continue
    if (kind === "state" || kind === "other" || (kind === "component" && !isTsx)) {
      manual.push(`${file}: ${kind} ${kinds.map(k => k.name).join(", ")} — move by hand`)
      continue
    }
    // A hook file is named after its hook (hooks/useFoo.ts); the other kinds are <base>.<suffix>.ts.
    const target =
      kind === "hook" ? `${unit}/hooks/${kinds[0].name}.ts` : `${unit}/${FOLDER[kind]}/${base}.${SUFFIX[kind]}.ts`
    moves.push({ st, kind, names: kinds.map(k => k.name), target })
  }
  if (!moves.length) {
    console.log(`clean ${file}`)
    continue
  }

  const imports = importsOf(sf)
  const topNames = new Map() // name → destination file (source or target)
  for (const { kinds } of decls) for (const k of kinds) topNames.set(k.name, file)
  for (const m of moves) for (const n of m.names) topNames.set(n, m.target)
  const typeNames = new Set(decls.flatMap(d => d.kinds.filter(k => k.kind === "type").map(k => k.name)))

  /**
   * Import needs of a piece of code that will live in `owner`.
   * @param nodes - The statements.
   * @param owner - The file they will live in.
   * @returns Import needs.
   */
  const needsFor = (nodes: ts.Node[], owner: string): Need[] => {
    const refs = new Set<string>()
    for (const n of nodes) for (const r of referenced(n)) refs.add(r)
    const needs: Need[] = []
    for (const r of refs) {
      if (imports.has(r)) {
        const i = imports.get(r)!
        const target = resolveSpec(file, i.spec)
        const spec = target
          ? specFor(owner, PROBE.map(e => target + e).find(p => existsSync(join(ROOT, p))) ?? target + ".ts")
          : i.spec
        needs.push({ spec, imported: i.imported, local: r, typeOnly: i.typeOnly, kind: i.kind })
      } else if (topNames.has(r) && topNames.get(r) !== owner) {
        const dest = topNames.get(r)!
        if (dest === file) manual.push(`${file}: ${r} stays here but is used by ${owner} (check for a cycle)`)
        needs.push({
          spec: specFor(owner, dest),
          imported: r,
          local: r,
          typeOnly: typeNames.has(r),
          kind: "named"
        })
      }
    }
    return needs
  }

  // Build each target file.
  const byTarget = new Map<string, typeof moves>()
  for (const m of moves) byTarget.set(m.target, [...(byTarget.get(m.target) ?? []), m])
  for (const [target, ms] of byTarget) {
    const body = ms.map(m => exported(m.st, sf)).join("\n\n")
    const needs = needsFor(
      ms.map(m => m.st),
      target
    )
    const existing = read(target)
    const head = renderImports(needs).join("\n")
    let next = `${head}${head ? "\n\n" : ""}${body}\n`
    if (existing) {
      const headLine = head ? head + "\n" : ""
      next = existing.replace(/((?:^import[^\n]*\n)*)/, `$1${headLine}`) + "\n" + body + "\n"
    }
    writes.set(target, next)
  }

  // Rewrite the source: drop moved statements, re-import what it still uses, prune dead imports.
  const movedSet = new Set(moves.map(m => m.st))
  const keep = sf.statements.filter(st => !movedSet.has(st) && !ts.isImportDeclaration(st))
  const keptText = keep.map(st => st.getFullText(sf)).join("")
  const stillUsed = new Set<string>()
  for (const st of keep) for (const r of referenced(st)) stillUsed.add(r)
  const imp: string[] = []
  for (const st of sf.statements) {
    if (!ts.isImportDeclaration(st)) continue
    if (!st.importClause) {
      imp.push(st.getText(sf))
      continue
    }
    const spec = (st.moduleSpecifier as ts.StringLiteral).text
    const needs: Need[] = [...importsOf({ statements: [st] }).entries()]
      .filter(([local]) => stillUsed.has(local))
      .map(([local, i]) => ({ spec, imported: i.imported, local, typeOnly: i.typeOnly, kind: i.kind }))
    imp.push(...renderImports(needs))
  }
  const back: Need[] = []
  for (const m of moves)
    for (const n of m.names)
      if (stillUsed.has(n))
        back.push({
          spec: specFor(file, m.target),
          imported: n,
          local: n,
          typeOnly: m.kind === "type",
          kind: "named"
        })
  const header = sf.statements.length ? text.slice(0, sf.statements[0].getFullStart()) : ""
  const leadComment = /^\s*(\/\*\*[\s\S]*?\*\/)\s*\n(?=import)/.exec(sf.statements[0]?.getFullText(sf) ?? "")?.[1]
  const newSource = [
    header + (leadComment ? leadComment + "\n" : ""),
    [...imp, ...renderImports(back)].join("\n"),
    keptText
  ]
    .join("\n")
    .replace(/^\n+/, "")
  writes.set(file, newSource.trimEnd() + "\n")

  // Rewrite every importer of a moved, exported symbol.
  const exportedMoved = new Map<string, (typeof moves)[number]>() // name → target
  for (const m of moves)
    if (hasModifier(m.st, ts.SyntaxKind.ExportKeyword)) for (const n of m.names) exportedMoved.set(n, m)
  if (!exportedMoved.size) continue
  const fileStem = stem(file)
  const importers: { file: string; text: string }[] = []
  for (const other of allFiles()) {
    if (other === file || byTarget.has(other)) continue
    const otext = read(other)!
    if (otext.includes(posix.basename(fileStem)) || otext.includes(posix.basename(posix.dirname(fileStem))))
      importers.push({ file: other, text: otext })
  }
  const importerTrees = await treesOf(importers)
  for (const [at, { file: other, text: otext }] of importers.entries()) {
    const osf = importerTrees[at]
    let changed = otext
    const edits: [ts.Statement, string][] = []
    for (const st of osf.statements) {
      const isImp = ts.isImportDeclaration(st)
      const isExp = ts.isExportDeclaration(st) && st.moduleSpecifier
      if (!isImp && !isExp) continue
      const spec = (st.moduleSpecifier as ts.StringLiteral).text
      if (resolveSpec(other, spec) !== fileStem) continue
      if (isExp && !st.exportClause) {
        // `export * from "./file"`: re-export each target too.
        const targets = [...new Set([...exportedMoved.values()].map(m => m.target))]
        const extra = targets.map(t => {
          const onlyTypes = [...exportedMoved.values()].filter(m => m.target === t).every(m => m.kind === "type")
          return `export ${onlyTypes ? "type " : ""}* from "${specFor(other, t)}"`
        })
        edits.push([st, [st.getText(osf), ...extra].join("\n")])
        continue
      }
      const ec = isImp ? undefined : (st as ts.ExportDeclaration).exportClause
      let elements: readonly (ts.ImportSpecifier | ts.ExportSpecifier)[] =
        ec && ts.isNamedExports(ec) ? ec.elements : []
      if (isImp) {
        const nb = st.importClause?.namedBindings
        elements = nb && ts.isNamedImports(nb) ? nb.elements : []
      }
      const stay: string[] = []
      const go = new Map<string, { el: ts.ImportSpecifier | ts.ExportSpecifier; m: (typeof moves)[number] }[]>()
      for (const el of elements) {
        const name = (el.propertyName ?? el.name).text
        if (exportedMoved.has(name)) {
          const m = exportedMoved.get(name)!
          go.set(m.target, [...(go.get(m.target) ?? []), { el, m }])
        } else stay.push(el.getText(osf))
      }
      if (!go.size) continue
      const typeOnlyStmt = isImp
        ? isTypeOnlyClause((st as ts.ImportDeclaration).importClause)
        : (st as ts.ExportDeclaration).isTypeOnly
      const kw = isImp ? "import" : "export"
      const lines: string[] = []
      const def =
        isImp && (st as ts.ImportDeclaration).importClause?.name
          ? (st as ts.ImportDeclaration).importClause!.name!.text
          : null
      if (stay.length || def) {
        const braces = stay.length ? "{ " + stay.join(", ") + " }" : null
        lines.push(
          `${kw} ${typeOnlyStmt ? "type " : ""}${[def, braces].filter(Boolean).join(", ")} from "${spec}"`
        )
      }
      for (const [t, els] of go) {
        const allTypes = typeOnlyStmt || els.every(({ el, m }) => el.isTypeOnly || m.kind === "type")
        const parts = els.map(({ el }) => el.getText(osf).replace(/^type\s+/, ""))
        lines.push(`${kw} ${allTypes ? "type " : ""}{ ${parts.join(", ")} } from "${specFor(other, t)}"`)
      }
      edits.push([st, lines.join("\n")])
    }
    for (const [st, rep] of edits.toReversed())
      changed = changed.slice(0, st.getStart(osf)) + rep + changed.slice(st.getEnd())
    if (changed !== otext) writes.set(other, changed)
    if (/vi\.mock\(/.test(otext) && otext.includes(posix.basename(fileStem)))
      manual.push(`${other}: vi.mock of ${file} — check that the mocked names still come from it`)
  }
  console.log(`split ${file} → ${[...byTarget.keys()].join(", ")}`)
}

for (const [f, t] of writes) {
  if (dry) {
    console.log(`  would write ${f}`)
    continue
  }
  mkdirSync(dirname(join(ROOT, f)), { recursive: true })
  writeFileSync(join(ROOT, f), t)
}
if (manual.length) console.log("\nManual follow-ups:\n  " + [...new Set(manual)].join("\n  "))
console.log(`${writes.size} file(s) ${dry ? "would change" : "written"}`)
