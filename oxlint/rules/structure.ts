// Folder-structure rules (rulebook "Structure Base Code Project Frontend ReactJS", 4.1 rule 9) enforced with oxlint:
// no `export *`, barrel-only imports, file naming, file size and locale isolation. Data lives in `structure.config.ts`.
import { existsSync, statSync } from "node:fs"
import { basename, dirname, resolve } from "node:path"
import {
  DATA_EXEMPT,
  DEEP_IMPORT_BASELINE,
  KIND_FOLDERS,
  MAX_LINES,
  MAX_PAGE_LINES,
  PENDING,
  ROOT,
  relPath,
  sourceOf
} from "../structure.config.ts"
import type { AstNode, Rule, RuleContext, Visitors } from "../types.ts"

const TOP = { loc: { start: { line: 1, column: 0 }, end: { line: 1, column: 1 } } }

/**
 * Whether the rules skip a file: anything outside `src/`, tests, stories, `src/test/**` and declaration files.
 * @param rel - Repo-relative posix path.
 * @returns True when the file is exempt.
 */
const isExempt = (rel: string): boolean =>
  !rel.startsWith("src/") ||
  rel.startsWith("src/test/") ||
  /(^|\/)(tests|__tests__)\//.test(rel) ||
  /\.(test|spec|stories)\.[cm]?[jt]sx?$/.test(rel) ||
  rel.endsWith(".d.ts")

/**
 * Resolve an import specifier to a file or directory on disk.
 * @param source - Module specifier (`@/` alias or relative).
 * @param filename - Absolute path of the importing file.
 * @returns `{ kind: "barrel" | "file", abs }` or undefined when it is a package or does not exist.
 */
const resolveOnDisk = (source: string, filename: string): { kind: "barrel" | "file"; abs: string } | undefined => {
  const base = source.startsWith("@/")
    ? resolve(ROOT, "src", source.slice(2))
    : source.startsWith(".")
      ? resolve(dirname(filename), source)
      : undefined
  if (!base) return undefined
  const abs = base.replace(/\?.*$/, "")
  if (existsSync(abs) && statSync(abs).isDirectory()) {
    const index = ["index.ts", "index.tsx"].find(f => existsSync(resolve(abs, f)))
    return index ? { kind: "barrel", abs } : undefined
  }
  const file = [abs, `${abs}.ts`, `${abs}.tsx`].find(f => existsSync(f) && statSync(f).isFile())
  return file ? { kind: "file", abs: file } : undefined
}

/**
 * Visitors for every static import, re-export and dynamic `import()`.
 * @param check - Called with the node and its specifier.
 * @param dynamic - Whether dynamic imports are included.
 * @returns The visitor map.
 */
const onSources = (check: (node: AstNode, source: string, dynamic: boolean) => void): Visitors => {
  const visit = (dynamic: boolean) => (node: AstNode) => {
    const source = sourceOf(node)
    if (source !== undefined) check(node, source, dynamic)
  }
  return {
    ImportDeclaration: visit(false),
    ExportNamedDeclaration: visit(false),
    ExportAllDeclaration: visit(false),
    ImportExpression: visit(true)
  }
}

export const noExportAll: Rule = {
  meta: { type: "problem", docs: { description: "No `export * from`: barrels list their names explicitly." } },
  create(context: RuleContext): Visitors {
    if (isExempt(relPath(context.filename))) return {}
    return {
      ExportAllDeclaration(node) {
        context.report({
          node,
          message: 'Do not use `export * from`; re-export explicit names (`export { a, b } from "./x"`).'
        })
      }
    }
  }
}

export const noDeepImport: Rule = {
  meta: {
    type: "problem",
    docs: { description: "An import from another folder targets that folder's index.ts barrel." }
  },
  create(context: RuleContext): Visitors {
    const rel = relPath(context.filename)
    if (isExempt(rel) || rel.startsWith("src/core/workers/")) return {}
    return onSources((node, source, dynamic) => {
      if (!source.startsWith(".") && !source.startsWith("@/")) return
      if (/\.css(\?.*)?$/.test(source) || /(\.worker(\.[tj]s)?|\?worker.*|\?(url|raw))$/.test(source)) return
      if (/\/locales\/(en|id)$/.test(source)) return // owned by rona/locales-import (src/app/i18n reads them)
      if (dynamic && /\/pages\/[A-Z][A-Za-z0-9]*Page$/.test(source)) return
      if (DEEP_IMPORT_BASELINE[rel]?.includes(source)) return // predates the rule; the baseline only shrinks
      const target = resolveOnDisk(source, context.filename)
      if (target?.kind === "file" && dirname(target.abs) === dirname(context.filename)) return // same folder
      // A barrel gathers its own subtree, so an index file may name files below it.
      if (
        target &&
        /^index\.tsx?$/.test(basename(context.filename)) &&
        target.abs.startsWith(`${dirname(context.filename)}/`)
      )
        return
      if (target?.kind === "barrel") return // any folder with an index.ts is a public entry
      context.report({
        node,
        message: `Import "${source}" reaches past a folder boundary; import the folder's barrel instead (e.g. "../helpers" or "@/shared/<area>").`
      })
    })
  }
}

const KEBAB = "[a-z0-9]+(?:-[a-z0-9]+)*"
const SUFFIX_OF_KIND = Object.values(KIND_FOLDERS)
const KIND_BY_SUFFIX = Object.fromEntries(Object.entries(KIND_FOLDERS).map(([folder, suffix]) => [suffix, folder]))

/**
 * Naming problem of a file, if any.
 * @param rel - Repo-relative posix path under `src/`.
 * @returns The message to report, or undefined when the name is fine.
 */
const nameProblem = (rel: string): string | undefined => {
  const file = basename(rel)
  const folder = basename(dirname(rel))
  if (/^index\.tsx?$/.test(file) || rel === "src/app/main.tsx" || /\/locales\/(en|id)\.ts$/.test(rel))
    return undefined
  const suffixed = new RegExp(`^${KEBAB}\\.(${SUFFIX_OF_KIND.join("|")})\\.ts$`).exec(file)
  // A kind folder may group its files in topic subfolders (`services/mcp-bridge/x.service.ts`).
  if (suffixed && !dirname(rel).split("/").includes(KIND_BY_SUFFIX[suffixed[1]]))
    return `"${file}" belongs in a "${KIND_BY_SUFFIX[suffixed[1]]}/" folder, not "${folder}/".`
  if (suffixed && !(folder in KIND_FOLDERS)) return undefined // in a topic subfolder of its kind folder
  if (folder in KIND_FOLDERS) {
    const suffix = KIND_FOLDERS[folder]
    if (!new RegExp(`^${KEBAB}\\.${suffix}\\.ts$`).test(file) && !/^routes\.ts$|\.worker\.ts$/.test(file))
      return `Files in "${folder}/" are named "<kebab-topic>.${suffix}.ts"; rename "${file}".`
    return undefined
  }
  if (folder === "hooks")
    return /^use[A-Z][A-Za-z0-9]*\.tsx?$/.test(file) ? undefined : `Hooks are named "useXxx.ts"; rename "${file}".`
  if (folder === "pages")
    return /^[A-Z][A-Za-z0-9]*Page\.tsx$/.test(file)
      ? undefined
      : `Pages are named "<Name>Page.tsx"; rename "${file}".`
  if (file.endsWith(".tsx"))
    return /^[A-Z][A-Za-z0-9]*\.tsx$/.test(file)
      ? undefined
      : `Component files are PascalCase ("Name.tsx"); rename "${file}".`
  if (file.endsWith(".ts")) {
    const stem = file.replace(/\.(config|worker)\.ts$|\.ts$/, "")
    if (file === "routes.ts" || new RegExp(`^${KEBAB}$`).test(stem)) return undefined
    return `Non-component files are kebab-case ("my-topic.ts"); rename "${file}".`
  }
  return undefined
}

export const filenameConvention: Rule = {
  meta: {
    type: "problem",
    docs: { description: "File names carry the suffix of their kind folder (and vice versa)." }
  },
  create(context: RuleContext): Visitors {
    const rel = relPath(context.filename)
    if (isExempt(rel)) return {}
    return {
      Program() {
        const message = nameProblem(rel)
        if (message) context.report({ ...TOP, message })
      }
    }
  }
}

/**
 * Lines of code: blank and comment-only lines are not counted (same counting as `scripts/check-file-size.ts`).
 * @param text - File text.
 * @returns The number of code lines.
 */
const codeLines = (text: string): number =>
  text.split("\n").filter(line => {
    const t = line.trim()
    return t !== "" && !t.startsWith("//") && !t.startsWith("/*") && !t.startsWith("*")
  }).length

/**
 * File stem used by the PENDING list: no extension and no kind suffix.
 * @param rel - Repo-relative posix path.
 * @returns The stem, e.g. `webgl-renderer` for `webgl-renderer.service.ts`.
 */
const stemOf = (rel: string): string =>
  basename(rel)
    .replace(/\.[cm]?[jt]sx?$/, "")
    .replace(/\.(constants?|types?|helpers?|services?|stores?|schemas?|contexts?)$/, "")

export const maxLines: Rule = {
  meta: {
    type: "suggestion",
    docs: { description: "300 code lines per file, 120 for pages (PENDING and DATA_EXEMPT excepted)." }
  },
  create(context: RuleContext): Visitors {
    const rel = relPath(context.filename)
    if (isExempt(rel) || DATA_EXEMPT.some(({ re }) => re.test(rel)) || PENDING.includes(stemOf(rel))) return {}
    const limit = /\/pages\/[^/]*Page\.tsx$/.test(rel) ? MAX_PAGE_LINES : MAX_LINES
    return {
      Program() {
        const n = codeLines((context.sourceCode as unknown as { text: string }).text)
        if (n > limit)
          context.report({
            ...TOP,
            message: `File has ${n} code lines (limit ${limit}); split it by responsibility.`
          })
      }
    }
  }
}

export const localesImport: Rule = {
  meta: { type: "problem", docs: { description: "locales/ files are imported only from src/app/i18n/**." } },
  create(context: RuleContext): Visitors {
    const rel = relPath(context.filename)
    if (isExempt(rel) || rel.startsWith("src/app/i18n/") || /\/locales\//.test(rel)) return {}
    return onSources((node, source) => {
      if (!source.startsWith(".") && !source.startsWith("@/")) return
      const abs = source.startsWith("@/")
        ? resolve(ROOT, "src", source.slice(2))
        : resolve(dirname(context.filename), source)
      if (/\/locales(\/|$)/.test(abs.slice(ROOT.length)))
        context.report({
          node,
          message: `"${source}" is a locale file; only src/app/i18n/** may import locales/.`
        })
    })
  }
}
