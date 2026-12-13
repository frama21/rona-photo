/**
 * Layout codemod (dev-only, ADR-0053): `node scripts/restructure.ts --dry [--map <file>]` | `--apply [--no-prettier]`.
 * Moves the tree to the feature convention and rewrites every reference:
 *  1. `src/modules/<x>` → `src/features/<x>`;
 *  2. suffixes `.constant.ts` → `.constants.ts`, `.helper.ts` → `.helpers.ts`, `use-foo.hook.ts` → `useFoo.ts`;
 *  3. `<feature>/page.tsx` → `<feature>/pages/<Feature>Page.tsx`;
 *  4. every `ui/` folder → `components/` (except `shared/components/ui`, the primitives);
 *  5. kebab component `.tsx` files → PascalCase (tests and stories follow a renamed neighbour);
 *  6. a component folder with an entry component (`<Pascal(folder)>.tsx` in it or in its `ui/`) → PascalCase, the entry at its root;
 *  7. `develop/crop` and `develop/pipeline` merge into the develop kind folders (their `index.ts` barrels go away).
 * The old→new map is built first; specifiers are then resolved like TypeScript does (relative, `@/`, extensionless,
 * `/index`, directory) and rewritten in the same style. Idempotent: a second `--apply` finds nothing to do.
 */
import { execFileSync } from "node:child_process"
import {
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  renameSync,
  rmdirSync,
  rmSync,
  statSync,
  writeFileSync
} from "node:fs"
import { dirname, join, posix, resolve } from "node:path"
import ts from "@typescript/typescript6"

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
  ".claude",
  ".harness",
  ".firebase",
  "docs",
  "design-system",
  "public"
])
/** Folders scanned for TypeScript references. */
const CODE_ROOTS = ["src", "tests", "e2e", "oxlint", "scripts", "mcp", "perf", "training", ".storybook"]
/** Text files whose `src/…` path tokens are rewritten. */
const TEXT_FILES = [
  "package.json",
  "tsconfig.json",
  "tsconfig.app.json",
  "tsconfig.node.json",
  "tsconfig.mcp.json",
  ".prettierignore",
  ".dockerignore",
  ".oxlintrc.json",
  "sonar-project.properties",
  "lefthook.yml",
  "index.html",
  "firebase.json",
  "docker-compose.yml"
]
const SELF = new Set(["scripts/restructure.ts", "scripts/move.ts"])
/** Folder names that are kinds or structure, never component folders. */
const KIND_DIRS = new Set([
  "constants",
  "types",
  "helpers",
  "hooks",
  "services",
  "stores",
  "components",
  "tests",
  "i18n",
  "pages",
  "styles",
  "ui",
  "locales",
  "messages"
])
const EXTS = [".ts", ".tsx", ".js", ".mjs", ".json", ".css"]
const MOCK_CALLEES = /(^|\.)(mock|doMock|unmock|importActual|importMock|requireActual|requireMock)$/

const args = process.argv.slice(2)
const apply = args.includes("--apply")
const dry = args.includes("--dry")
const noPrettier = args.includes("--no-prettier")
const mapFlag = args.indexOf("--map")
const mapOut = mapFlag >= 0 ? args[mapFlag + 1] : undefined
if (apply === dry) {
  console.error(
    "usage: node scripts/restructure.ts (--dry [--map <file>] | --apply [--no-prettier] [--allow-dirty])"
  )
  process.exit(1)
}

/**
 * Every file below a repo-relative directory (posix paths, skipped folders left out).
 * @param dir - Repo-relative directory ("" for the root).
 * @param out - Accumulator.
 * @returns The repo-relative file paths.
 */
function walk(dir: string, out: string[] = []): string[] {
  if (!existsSync(join(ROOT, dir))) return out
  for (const name of readdirSync(join(ROOT, dir))) {
    if (SKIP.has(name)) continue
    const rel = dir ? `${dir}/${name}` : name
    if (statSync(join(ROOT, rel)).isDirectory()) walk(rel, out)
    else out.push(rel)
  }
  return out
}

/**
 * PascalCase of a kebab/snake name (`edit-panel` → `EditPanel`, `Rating` stays).
 * @param s - The name.
 * @returns The PascalCase name.
 */
const pascal = (s: string): string =>
  s
    .split(/[-_]/)
    .map(p => (p ? p[0].toUpperCase() + p.slice(1) : ""))
    .join("")
/**
 * camelCase of a kebab name (`use-foo-bar` → `useFooBar`).
 * @param s - The name.
 * @returns The camelCase name.
 */
const camel = (s: string): string => {
  const p = pascal(s)
  return p[0].toLowerCase() + p.slice(1)
}

// ---------------------------------------------------------------------------------------------------------------
// 1. The old tree and the rename plan
// ---------------------------------------------------------------------------------------------------------------

const oldFiles = walk("src").sort()
const oldSet = new Set(oldFiles)
const oldDirs = new Set<string>(["src"])
for (const f of oldFiles)
  for (let d = posix.dirname(f); d !== "." && d !== ""; d = posix.dirname(d)) oldDirs.add(d)

/** Barrels that disappear (rule 7): old index path → exported name → target. */
const BARRELS = ["src/modules/develop/crop/index.ts", "src/modules/develop/pipeline/index.ts"].filter(f =>
  oldSet.has(f)
)

/**
 * Whether a path is a unit test file.
 * @param f - Repo-relative path.
 * @returns True for `*.test.ts(x)` and `*.spec.ts(x)`.
 */
const isTest = (f: string): boolean => /\.(test|spec)\.tsx?$/.test(f)

/**
 * The entry component of a folder: `<Pascal(folder)>.tsx` directly in it or in its `ui/` (old paths).
 * @param dir - Old folder path.
 * @returns The old entry file path, or undefined.
 */
function entryOf(dir: string): string | undefined {
  const want = pascal(posix.basename(dir))
  for (const where of [dir, `${dir}/ui`]) {
    const hit = oldFiles.find(f => {
      if (posix.dirname(f) !== where || !f.endsWith(".tsx") || isTest(f) || f.endsWith(".stories.tsx"))
        return false
      return pascal(posix.basename(f, ".tsx")) === want
    })
    if (hit) return hit
  }
  return undefined
}

/** Old folder path → its entry file, for every folder that becomes PascalCase (rule 6). */
const flagged = new Map<string, string>()
for (const dir of oldDirs) {
  const segs = dir.split("/")
  const name = segs.at(-1) as string
  if (segs.length < 4 || !["modules", "app", "shared"].includes(segs[1])) continue
  if (KIND_DIRS.has(name) || segs.includes("tests") || name === pascal(name)) continue
  if (!segs.slice(2, -1).includes("components")) continue
  const entry = entryOf(dir)
  if (entry) flagged.set(dir, entry)
}
const entryFiles = new Set(flagged.values())

/**
 * New folder path of an old folder path.
 * @param dir - Old repo-relative folder.
 * @returns The new folder path.
 */
function mapDir(dir: string): string {
  const segs = dir.split("/")
  const out: string[] = []
  for (let i = 0; i < segs.length; i++) {
    const s = segs[i]
    const prefix = segs.slice(0, i + 1).join("/")
    if (i === 1 && segs[0] === "src" && s === "modules") out.push("features")
    else if (i === 3 && segs[2] === "develop" && (s === "crop" || s === "pipeline")) continue
    else if (s === "ui" && i > 1 && segs[i - 1] !== "components") out.push("components")
    else if (flagged.has(prefix)) out.push(pascal(s))
    else out.push(s)
  }
  return out.join("/")
}

/** What happened to one file, for the per-rule counts. */
type Tag = "modules" | "constants" | "helpers" | "hook" | "page" | "ui" | "pascal-file" | "folder" | "merge"

/**
 * New path of an old src file (null when the file disappears).
 * @param file - Old repo-relative path.
 * @returns The new path and the rules that touched it.
 */
function mapFileOf(file: string): { to: string | null; tags: Tag[] } {
  const tags: Tag[] = []
  const dir = posix.dirname(file)
  const base = posix.basename(file)
  if (BARRELS.includes(file)) return { to: null, tags: ["merge"] }
  if (file.startsWith("src/modules/")) tags.push("modules")
  if (/^src\/modules\/develop\/(crop|pipeline)\//.test(file)) tags.push("merge")
  let newDir = mapDir(dir)
  let name = base
  const page = /^src\/modules\/([^/]+)\/page\.tsx$/.exec(file)
  if (page) {
    tags.push("page")
    newDir = `${newDir}/pages`
    name = `${pascal(page[1])}Page.tsx`
  } else if (entryFiles.has(file)) {
    // The entry component leaves ui/ and sits at its folder's root.
    const owner = [...flagged].find(([, e]) => e === file)?.[0] as string
    newDir = mapDir(owner)
    if (posix.basename(dir) === "ui") tags.push("ui")
    name = renameTsx(file, base)
  } else if (/\.constant\.ts$/.test(base)) {
    name = base.replace(/\.constant\.ts$/, ".constants.ts")
    tags.push("constants")
  } else if (/\.helper\.ts$/.test(base)) {
    name = base.replace(/\.helper\.ts$/, ".helpers.ts")
    tags.push("helpers")
  } else if (/\.hook\.ts$/.test(base)) {
    name = `${camel(base.replace(/\.hook\.ts$/, ""))}.ts`
    tags.push("hook")
  } else if (base.endsWith(".tsx")) name = renameTsx(file, base)
  if (dir.split("/").some((s, i, a) => s === "ui" && i > 1 && a[i - 1] !== "components")) tags.push("ui")
  if (name !== base && base.endsWith(".tsx") && !page) tags.push("pascal-file")
  if (flagged.has(dir) || [...flagged.keys()].some(k => file.startsWith(`${k}/`))) tags.push("folder")
  return { to: `${newDir}/${name}`, tags }
}

/**
 * New name of a component file (rule 5).
 * @param file - Old repo-relative path.
 * @param base - Its file name.
 * @returns The new file name (unchanged when exempt or already PascalCase).
 */
function renameTsx(file: string, base: string): string {
  if (base === "index.tsx" || file === "src/app/main.tsx" || file.split("/").includes("tests")) return base
  const m = /^([^.]+)((?:\.stories|\.test)?)\.tsx$/.exec(base)
  if (!m || /^[A-Z]/.test(m[1])) return base
  // A test or story follows its subject only when the subject sits next to it.
  if (m[2] && !oldSet.has(`${posix.dirname(file)}/${m[1]}.tsx`)) return base
  return `${pascal(m[1])}${m[2]}.tsx`
}

const fileMap = new Map<string, string | null>()
const tagsOf = new Map<string, Tag[]>()
for (const f of oldFiles) {
  const { to, tags } = mapFileOf(f)
  fileMap.set(f, to)
  tagsOf.set(f, tags)
}
/**
 * Where an old src path lives after the move.
 * @param f - Old repo-relative file path.
 * @returns The new path (the same path for files outside src), or null when the file disappears.
 */
const newPathOf = (f: string): string | null => (fileMap.has(f) ? (fileMap.get(f) as string | null) : f)

// Collisions: two files to one target, or a target that is another moving file's old path.
const problems: string[] = []
const targets = new Map<string, string>()
for (const [from, to] of fileMap) {
  if (!to) continue
  const other = targets.get(to)
  if (other) problems.push(`collision: ${other} and ${from} both become ${to}`)
  else targets.set(to, from)
  if (to !== from && oldSet.has(to) && fileMap.get(to) !== to)
    problems.push(`order: ${from} → ${to}, but ${to} itself moves (${fileMap.get(to)})`)
}
const dirNotes: string[] = []
for (const d of oldDirs) {
  const segs = d.split("/")
  if (segs.at(-1) === "ui" && segs.length > 2 && segs.at(-2) !== "components") {
    const parent = posix.dirname(d)
    if (oldDirs.has(`${parent}/components`))
      dirNotes.push(
        `${d} → merges into the existing ${parent}/components (no file-name clash required to be safe)`
      )
  }
}

// ---------------------------------------------------------------------------------------------------------------
// 2. Specifier resolution and rewriting
// ---------------------------------------------------------------------------------------------------------------

/** How an old specifier pointed at its target. */
interface Hit {
  /** `file` = written with its extension, `bare` = extensionless, `index` = a folder through its index, `dir` = a folder. */
  how: "file" | "bare" | "index" | "dir"
  /** Old repo path of the file (`file`, `bare`, `index`) or folder (`dir`). */
  target: string
  ext: string
}

/**
 * Resolves an old repo path the way TypeScript would.
 * @param p - Normalized repo-relative path (no query).
 * @returns The hit, or null when it names nothing in src.
 */
function probe(p: string): Hit | null {
  if (oldSet.has(p)) return { how: "file", target: p, ext: "" }
  for (const ext of EXTS) if (oldSet.has(p + ext)) return { how: "bare", target: p + ext, ext }
  for (const ext of [".ts", ".tsx"])
    if (oldSet.has(`${p}/index${ext}`)) return { how: "index", target: `${p}/index${ext}`, ext }
  if (oldDirs.has(p)) return { how: "dir", target: p, ext: "" }
  return null
}

/** A specifier split into its parts. */
interface Spec {
  style: "alias" | "relative" | "slash-src" | "src"
  path: string
  query: string
}

/**
 * Resolves a string to an old repo path.
 * @param text - The string literal text.
 * @param importerOld - Old repo path of the file that holds it.
 * @returns The style and normalized path, or null when it is not a path into the repo.
 */
function parseSpec(text: string, importerOld: string): Spec | null {
  const q = text.search(/[?#]/)
  const query = q >= 0 ? text.slice(q) : ""
  const t = q >= 0 ? text.slice(0, q) : text
  const dirOfImporter = posix.dirname(importerOld)
  if (t.startsWith("@/")) return { style: "alias", path: posix.normalize(`src/${t.slice(2)}`), query }
  if (t === "." || t === ".." || t.startsWith("./") || t.startsWith("../"))
    return { style: "relative", path: posix.normalize(posix.join(dirOfImporter, t)), query }
  if (t.startsWith("/src/")) return { style: "slash-src", path: posix.normalize(t.slice(1)), query }
  if (t.startsWith("src/")) return { style: "src", path: posix.normalize(t), query }
  return null
}

/**
 * Spelling of a new target in the style of the old specifier.
 * @param spec - The parsed old specifier.
 * @param hit - What it resolved to.
 * @param importerNew - New repo path of the importer.
 * @returns The new specifier text, or null when the target disappears.
 */
function respell(spec: Spec, hit: Hit, importerNew: string): string | null {
  let target: string
  if (hit.how === "dir") target = mapDir(hit.target)
  else {
    const np = newPathOf(hit.target)
    if (!np) return null
    if (hit.how === "file") target = np
    else if (hit.how === "bare") target = np.slice(0, -hit.ext.length)
    else target = posix.dirname(np) // folder imported through its index
  }
  let out: string
  if (spec.style === "alias") out = `@/${target.replace(/^src\//, "")}`
  else if (spec.style === "slash-src") out = `/${target}`
  else if (spec.style === "src") out = target
  else {
    out = posix.relative(posix.dirname(importerNew), target)
    if (out === "") out = "."
    else if (!out.startsWith(".")) out = `./${out}`
  }
  return out + spec.query
}

/** Re-exports of a disappearing barrel: exported name → old target file and type-ness. */
const barrelTable = new Map<string, Map<string, { file: string; typeOnly: boolean }>>()
for (const b of BARRELS) {
  const sf = ts.createSourceFile(b, readFileSync(join(ROOT, b), "utf8"), ts.ScriptTarget.Latest, true)
  const names = new Map<string, { file: string; typeOnly: boolean }>()
  for (const st of sf.statements)
    if (ts.isExportDeclaration(st) && st.moduleSpecifier && ts.isStringLiteral(st.moduleSpecifier)) {
      const hit = probe(posix.normalize(posix.join(posix.dirname(b), st.moduleSpecifier.text)))
      if (!hit || !st.exportClause || !ts.isNamedExports(st.exportClause)) continue
      for (const el of st.exportClause.elements)
        names.set(el.name.text, { file: hit.target, typeOnly: st.isTypeOnly || el.isTypeOnly })
    }
  barrelTable.set(b, names)
}

const unresolved: string[] = []
const rewriteCounts = new Map<string, number>()
let specCount = 0

/**
 * Rewrites the references in one TypeScript file.
 * @param file - Old repo-relative path.
 * @param src - Its text.
 * @returns The new text.
 */
function rewriteTs(file: string, src: string): string {
  const importerNew = newPathOf(file) ?? file
  const sf = ts.createSourceFile(
    file,
    src,
    ts.ScriptTarget.Latest,
    true,
    file.endsWith("x") ? ts.ScriptKind.TSX : ts.ScriptKind.TS
  )
  const edits: { start: number; end: number; text: string }[] = []
  const handled = new Set<ts.Node>()

  /**
   * Whether a string sits where a bare `.`/`..`/`./` may be a specifier.
   * @param node - The string literal.
   * @returns True for import-like positions.
   */
  const importLike = (node: ts.Node): boolean => {
    const p = node.parent
    if (!p) return false
    if (ts.isImportDeclaration(p) || ts.isExportDeclaration(p) || ts.isExternalModuleReference(p)) return true
    if (ts.isLiteralTypeNode(p) && ts.isImportTypeNode(p.parent)) return true
    if (ts.isCallExpression(p) && p.arguments[0] === node) {
      if (p.expression.kind === ts.SyntaxKind.ImportKeyword) return true
      return MOCK_CALLEES.test(p.expression.getText(sf)) || p.expression.getText(sf) === "require"
    }
    return ts.isNewExpression(p) && p.expression.getText(sf) === "URL" && p.arguments?.[0] === node
  }

  /**
   * Visits a node and records the edits it needs.
   * @param node - Current node.
   */
  const visit = (node: ts.Node): void => {
    // `import { x } from "<barrel>"` of a removed barrel becomes one import per real file.
    if (ts.isImportDeclaration(node) && ts.isStringLiteral(node.moduleSpecifier)) {
      const spec = parseSpec(node.moduleSpecifier.text, file)
      const hit = spec && probe(spec.path)
      if (spec && hit && hit.how !== "dir" && BARRELS.includes(hit.target)) {
        handled.add(node.moduleSpecifier)
        const bind = node.importClause?.namedBindings
        const table = barrelTable.get(hit.target) as Map<string, { file: string; typeOnly: boolean }>
        if (!node.importClause || node.importClause.name || !bind || !ts.isNamedImports(bind)) {
          unresolved.push(`${file}: import of removed barrel ${hit.target} is not a plain named import`)
        } else {
          const groups = new Map<string, string[]>()
          for (const el of bind.elements) {
            const orig = (el.propertyName ?? el.name).text
            const dest = table.get(orig)
            if (!dest) {
              unresolved.push(`${file}: ${orig} is not exported by ${hit.target}`)
              continue
            }
            const typeOnly = node.importClause.isTypeOnly || el.isTypeOnly || dest.typeOnly
            const local = el.propertyName ? `${orig} as ${el.name.text}` : orig
            const list = groups.get(dest.file) ?? []
            list.push(typeOnly && !node.importClause.isTypeOnly ? `type ${local}` : local)
            groups.set(dest.file, list)
          }
          const lines: string[] = []
          for (const [dest, names] of groups) {
            const where = respell(
              spec,
              { how: "bare", target: dest, ext: dest.endsWith(".tsx") ? ".tsx" : ".ts" },
              importerNew
            )
            lines.push(
              `import ${node.importClause.isTypeOnly ? "type " : ""}{ ${names.join(", ")} } from "${where}"`
            )
          }
          if (lines.length) edits.push({ start: node.getStart(sf), end: node.getEnd(), text: lines.join("\n") })
          rewriteCounts.set(file, (rewriteCounts.get(file) ?? 0) + 1)
          specCount++
        }
      }
    }
    if ((ts.isStringLiteral(node) || ts.isNoSubstitutionTemplateLiteral(node)) && !handled.has(node)) {
      const text = node.text
      const spec = parseSpec(text, file)
      if (spec && (!/^[./]*$/.test(spec.path) || importLike(node))) {
        const hit = probe(spec.path)
        if (hit) {
          if (
            (hit.how !== "dir" && BARRELS.includes(hit.target)) ||
            (hit.how === "dir" && spec.path === "src/modules/develop/crop")
          ) {
            unresolved.push(`${file}: "${text}" reaches a removed barrel outside a plain import`)
          } else {
            const next = respell(spec, hit, importerNew)
            if (next === null) unresolved.push(`${file}: "${text}" points at a file that disappears`)
            else if (next !== text) {
              edits.push({ start: node.getStart(sf) + 1, end: node.getEnd() - 1, text: next })
              rewriteCounts.set(file, (rewriteCounts.get(file) ?? 0) + 1)
              specCount++
            }
          }
        } else if (
          (spec.style === "alias" || (spec.style === "relative" && spec.path.startsWith("src/"))) &&
          importLike(node)
        ) {
          unresolved.push(`${file}: "${text}"`)
        }
      }
    }
    ts.forEachChild(node, visit)
  }
  visit(sf)
  edits.sort((a, b) => b.start - a.start)
  let out = src
  for (const e of edits) out = out.slice(0, e.start) + e.text + out.slice(e.end)
  return out
}

/**
 * The rename that needs no resolution: path prefixes in comments, regex strings and text files.
 * @param text - File text.
 * @returns The text with `src/modules` and `@/modules` replaced.
 */
function rawModules(text: string): string {
  return text
    .replace(/(?<![\w-])(src(?:\/|\\\/))modules(?![\w-])/g, "$1features")
    .replace(/@\/modules(?![\w-])/g, "@/features")
}

/**
 * Rewrites `src/…` path tokens in a text file (JSON keys, ignore lists, globs).
 * @param text - File text.
 * @returns The new text.
 */
function rewriteText(text: string): string {
  const out = text.replace(
    /(?<![\w@./-])((?:\.\/)?)(src(?:\/[\w.@*-]+)+\/?)/g,
    (whole, dot: string, tok: string) => {
      const trailing = tok.endsWith("/")
      const t = trailing ? tok.slice(0, -1) : tok
      const star = t.indexOf("*")
      const head = star < 0 ? t : t.slice(0, Math.max(t.lastIndexOf("/", star), 0))
      const tail = t.slice(head.length)
      let next = head
      if (oldSet.has(head)) next = newPathOf(head) ?? head
      else if (oldDirs.has(head)) next = mapDir(head)
      return next === head ? whole : `${dot}${next}${tail}${trailing ? "/" : ""}`
    }
  )
  return rawModules(out)
}

// ---------------------------------------------------------------------------------------------------------------
// 3. Rule files that know the old convention
// ---------------------------------------------------------------------------------------------------------------

/** One literal edit of a rule file; skipped when already applied. */
interface Patch {
  file: string
  from: string | RegExp
  to: string
  all?: boolean
}

/** Edits that keep the guard scripts valid under the new names (applied after the generic rewrite). */
const PATCHES: Patch[] = [
  // separation-rules.ts: roles come from folder + name now.
  {
    file: "scripts/separation-rules.ts",
    from: `  if (file.endsWith("/page.tsx")) return "view"
  if (file.endsWith(".tsx")) return "component"
  const m = /\\.(constant|types|helper|hook|service|store)\\.ts$/.exec(file)
  return m ? m[1] : "unclassified"`,
    to: `  if (/\\/pages\\/[A-Za-z0-9]+Page\\.tsx$/.test(file)) return "view"
  if (file.endsWith(".tsx")) return "component"
  if (/\\/hooks\\/use[A-Z][A-Za-z0-9]*\\.ts$/.test(file)) return "hook"
  const m = /\\.(constants|types|helpers|service|store)\\.ts$/.exec(file)
  return m ? m[1].replace(/s$/, "").replace(/^type$/, "types") : "unclassified"`
  },
  {
    file: "scripts/separation-rules.ts",
    from: "no kind suffix (.constant/.types/.helper/.hook/.service/.store.ts)",
    to: "no kind suffix (.constants/.types/.helpers/.service/.store.ts, hooks/useX.ts)"
  },
  // split.ts: generate the new names.
  {
    file: "scripts/split.ts",
    from: `const SUFFIX: Record<string, string> = {
  constant: "constant",
  type: "types",
  helper: "helper",
  hook: "hook",`,
    to: `const SUFFIX: Record<string, string> = {
  constant: "constants",
  type: "types",
  helper: "helpers",
  hook: "",`
  },
  {
    file: "scripts/split.ts",
    from: `const moduleComponents = /^src\\/features\\/[^/]+\\/components$/.test(dir)`,
    to: `const moduleComponents = /^src\\/features\\/[^/]+\\/(components|pages)$/.test(dir)`
  },
  {
    file: "scripts/split.ts",
    from: `.replace(/\\.(constant|types|helper|hook|service|store)$/, "")
  return { unit: dir, base: name === "page" ? posix.basename(dir) + "-page" : kebab(name) }`,
    to: `.replace(/\\.(constants?|types|helpers?|hooks?|service|store)$/, "")
  return { unit: dir, base: kebab(name) }`
  },
  {
    file: "scripts/split.ts",
    from: `    const fname = kind === "hook" ? kebab(kinds[0].name) : base
    const target = \`\${unit}/\${FOLDER[kind]}/\${fname}.\${SUFFIX[kind]}.ts\``,
    to: `    // A hook file is named after its hook (hooks/useFoo.ts); the other kinds are <base>.<suffix>.ts.
    const target =
      kind === "hook" ? \`\${unit}/hooks/\${kinds[0].name}.ts\` : \`\${unit}/\${FOLDER[kind]}/\${base}.\${SUFFIX[kind]}.ts\``
  },
  {
    file: "scripts/split.ts",
    from: "constants/<base>.constant.ts, types/<base>.types.ts, helpers/<base>.helper.ts, hooks/<use-name>.hook.ts,",
    to: "constants/<base>.constants.ts, types/<base>.types.ts, helpers/<base>.helpers.ts, hooks/<useName>.ts,"
  },
  // check-layout.ts: src holds app, features, core, shared.
  { file: "scripts/check-layout.ts", from: /\bmodules\b/g, to: "features" },
  { file: "scripts/check-layout.ts", from: /\bmodule\b/g, to: "feature" },
  { file: "scripts/check-layout.ts", from: /\bevery module\b/g, to: "every feature" },
  // guards.test.ts: the layout and role fixtures.
  {
    file: "scripts/guards.test.ts",
    from: `test("layout: only app, modules, core and shared at the top of src/, and every module has an entry", () => {
  assert.deepEqual(layoutProblems({ topLevel: ["app", "modules", "core", "shared"], modules: { a: true } }), [])
  assert.equal(layoutProblems({ topLevel: ["app", "features"], modules: {} }).length, 1)
  assert.equal(layoutProblems({ topLevel: ["app"], modules: { a: false } }).length, 1)`,
    to: `test("layout: only app, features, core and shared at the top of src/, and every feature has an entry", () => {
  assert.deepEqual(layoutProblems({ topLevel: ["app", "features", "core", "shared"], features: { a: true } }), [])
  assert.equal(layoutProblems({ topLevel: ["app", "modules"], features: {} }).length, 1)
  assert.equal(layoutProblems({ topLevel: ["app"], features: { a: false } }).length, 1)`
  },
  {
    file: "scripts/guards.test.ts",
    from: `src/features/x/page.tsx`,
    to: `src/features/x/pages/XPage.tsx`,
    all: true
  },
  {
    file: "scripts/guards.test.ts",
    from: /^(.*(?:roleOf|violations|findLiterals)\(.*)\.(constant|helper)\.ts/gm,
    to: "$1.$2s.ts"
  },
  { file: "scripts/guards.test.ts", from: "a.constant.ts", to: "a.constants.ts", all: true },
  { file: "scripts/guards.test.ts", from: "(*.constant.ts)", to: "(*.constants.ts)" },
  { file: "scripts/guards.test.ts", from: String.raw`hydrate\.helper\.ts`, to: String.raw`hydrate\.helpers\.ts` },
  // check-i18n-literals.ts and check-coverage.ts: file suffix and folder names.
  {
    file: "scripts/check-i18n-literals.ts",
    from: `fileName.endsWith(".constant.ts")`,
    to: `fileName.endsWith(".constants.ts")`
  },
  { file: "scripts/check-i18n-literals.ts", from: "labels.constant.ts", to: "labels.constants.ts", all: true },
  { file: "scripts/check-i18n-literals.ts", from: "`*.constant.ts`", to: "`*.constants.ts`" },
  { file: "scripts/check-i18n-literals.ts", from: "(labels.helper.ts)", to: "(labels.helpers.ts)" },
  {
    file: "scripts/check-i18n-literals.ts",
    from: "develop/helpers/labels.helper.ts",
    to: "develop/helpers/labels.helpers.ts"
  },
  {
    file: "scripts/check-coverage.ts",
    from: "modules\\/[^/]+\\/components\\/",
    to: "features\\/[^/]+\\/components\\/"
  },
  { file: "scripts/check-coverage.ts", from: "(app|modules)\\/.*\\.tsx", to: "(app|features)\\/.*\\.tsx" },
  {
    file: "scripts/check-coverage.ts",
    from: "/^src\\/(modules|shared\\/services)\\//",
    to: "/^src\\/(features|shared\\/services)\\//"
  },
  // vite.config.ts: a page chunk carries its feature name.
  {
    file: "vite.config.ts",
    from: String.raw`/[\\/]src[\\/]modules[\\/]([^\\/]+)[\\/]page\.tsx$/`,
    to: String.raw`/[\\/]src[\\/]features[\\/]([^\\/]+)[\\/]pages[\\/][A-Za-z0-9]+Page\.tsx$/`
  },
  // playwright.config.ts: the project name follows the folder.
  { file: "playwright.config.ts", from: 'name: "modules"', to: 'name: "features"' }
]

/**
 * Applies the rule-file patches to in-memory texts.
 * @param texts - Repo path → current text (new texts are written back into it).
 * @param log - Receives one line per patch.
 */
function applyPatches(texts: Map<string, string>, log: string[]): void {
  for (const p of PATCHES) {
    const cur =
      texts.get(p.file) ?? (existsSync(join(ROOT, p.file)) ? readFileSync(join(ROOT, p.file), "utf8") : null)
    if (cur === null) {
      log.push(`patch ${p.file}: file missing`)
      continue
    }
    const next =
      typeof p.from === "string"
        ? cur.includes(p.from)
          ? cur.replaceAll(p.from, p.to)
          : cur
        : cur.replace(p.from, p.to)
    if (next !== cur) texts.set(p.file, next)
    else texts.set(p.file, cur)
    log.push(`patch ${p.file}: ${next !== cur ? "applied" : "nothing to do"}`)
  }
}

// ---------------------------------------------------------------------------------------------------------------
// 4. Run
// ---------------------------------------------------------------------------------------------------------------

/** Repo path → new text, for every file whose content changes. */
const newText = new Map<string, string>()
const scanTs = [
  ...CODE_ROOTS.flatMap(r => walk(r)).filter(f => /\.(ts|tsx|mts|mjs)$/.test(f)),
  ...readdirSync(ROOT).filter(f => /\.(ts|mts)$/.test(f))
].filter(f => !SELF.has(f))
const scanText = [...TEXT_FILES, ...walk("scripts").filter(f => f.endsWith(".json"))].filter(f =>
  existsSync(join(ROOT, f))
)

for (const f of new Set(scanTs)) {
  const src = readFileSync(join(ROOT, f), "utf8")
  const out = rawModules(rewriteTs(f, src))
  if (out !== src) newText.set(f, out)
}
for (const f of new Set(scanText)) {
  const src = readFileSync(join(ROOT, f), "utf8")
  const out = rewriteText(src)
  if (out !== src) newText.set(f, out)
}
const patchLog: string[] = []
const patchTexts = new Map<string, string>()
for (const [f, t] of newText) patchTexts.set(f, t)
applyPatches(patchTexts, patchLog)
for (const [f, t] of patchTexts) {
  const disk = existsSync(join(ROOT, f)) ? readFileSync(join(ROOT, f), "utf8") : ""
  if (t !== disk) newText.set(f, t)
}

// Summary -------------------------------------------------------------------------------------------------------
const moved = [...fileMap].filter(([f, t]) => t !== f)
const counts: Record<string, number> = {}
for (const [f] of moved) for (const t of new Set(tagsOf.get(f) ?? [])) counts[t] = (counts[t] ?? 0) + 1
const folderRenames = [...flagged.keys()].map(d => `${d} → ${mapDir(d)}`)
const dirMoves = [...oldDirs].filter(d => mapDir(d) !== d).length

console.log(`files in src: ${oldFiles.length}, moved or removed: ${moved.length}, folders changed: ${dirMoves}`)
console.log("per rule (a file can match several):", JSON.stringify(counts))
console.log(`removed barrels: ${BARRELS.join(", ") || "none"}`)
console.log(`PascalCase component folders (${folderRenames.length}):\n  ${folderRenames.join("\n  ")}`)
console.log(`ui/ folders merging into an existing components/ (${dirNotes.length}):\n  ${dirNotes.join("\n  ")}`)
console.log(`collisions/order problems (${problems.length}):\n  ${problems.join("\n  ")}`)
console.log(
  `specifiers rewritten: ${specCount} in ${rewriteCounts.size} files; files with new text: ${newText.size}`
)
console.log(`unresolved (${unresolved.length}):\n  ${unresolved.slice(0, 40).join("\n  ")}`)
console.log(patchLog.join("\n"))
if (mapOut) {
  const rewrites = Object.fromEntries(rewriteCounts)
  writeFileSync(
    mapOut,
    JSON.stringify(
      {
        files: Object.fromEntries(moved),
        folders: Object.fromEntries([...oldDirs].filter(d => mapDir(d) !== d).map(d => [d, mapDir(d)])),
        pascalFolders: folderRenames,
        collisions: problems,
        uiMerges: dirNotes,
        unresolved,
        rewrites,
        changedFiles: [...newText.keys()].sort()
      },
      null,
      2
    )
  )
  console.log(`map written to ${mapOut}`)
}

if (apply) {
  if (problems.length) {
    console.error("refusing to apply: resolve the collisions above first")
    process.exit(1)
  }
  const dirty = execFileSync("git", ["status", "--porcelain"], { cwd: ROOT, encoding: "utf8" })
    .split("\n")
    .filter(l => l && !/(scripts\/restructure\.ts|node_modules)$/.test(l))
  if (dirty.length && !args.includes("--allow-dirty")) {
    console.error(`refusing to apply: ${dirty.length} uncommitted change(s); commit them or pass --allow-dirty`)
    process.exit(1)
  }
  // Contents first (at the old paths), then the moves, then the content of moved files at their new paths.
  const writes = new Map(newText)
  for (const f of newText.keys()) if (fileMap.has(f) && fileMap.get(f) !== f) writes.delete(f)
  for (const [f, text] of writes) writeFileSync(join(ROOT, f), text)
  for (const [from, to] of moved) {
    if (to === null) {
      try {
        execFileSync("git", ["rm", "-q", "-f", from], { cwd: ROOT, stdio: "pipe" })
      } catch {
        rmSync(join(ROOT, from), { force: true })
      }
      continue
    }
    mkdirSync(join(ROOT, dirname(to)), { recursive: true })
    try {
      execFileSync("git", ["mv", from, to], { cwd: ROOT, stdio: "pipe" }) // NOSONAR: dev script, git from PATH
    } catch {
      renameSync(join(ROOT, from), join(ROOT, to)) // untracked file: a plain rename
    }
  }
  for (const [from, to] of moved) {
    const text = newText.get(from)
    if (to && text !== undefined) writeFileSync(join(ROOT, to), text)
  }
  // Drop folders the moves emptied.
  for (const d of [...oldDirs].sort((a, b) => b.length - a.length)) {
    const abs = join(ROOT, d)
    if (existsSync(abs) && readdirSync(abs).length === 0) rmdirSync(abs)
  }
  if (!noPrettier) {
    const changed = [...newText.keys()]
      .map(f => newPathOf(f) ?? f)
      .filter(f => /\.(ts|tsx)$/.test(f) && existsSync(join(ROOT, f)))
    for (let i = 0; i < changed.length; i += 100)
      execFileSync(
        "node_modules/.bin/prettier",
        ["--write", "--log-level", "warn", ...changed.slice(i, i + 100)],
        { cwd: ROOT }
      )
  }
  console.log(`applied: ${moved.length} files moved or removed, ${newText.size} files rewritten`)
}
