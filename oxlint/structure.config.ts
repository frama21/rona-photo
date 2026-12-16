// Data for the local oxlint rules (ADR-0020: app / modules / core / shared). Rule logic lives in `rules/`.
import { existsSync, readFileSync, statSync } from "node:fs"
import { dirname, relative, resolve, sep } from "node:path"
import type { AstNode } from "./types.ts"

/** Repository root (this file lives in `<root>/oxlint/`). */
export const ROOT = resolve(import.meta.dirname, "..")

/**
 * Element types, first match wins (specific patterns first). `re` runs on the repo-relative posix path; the capture
 * groups become `captures` (`module` for src/features/<module>).
 */
export const ELEMENTS: { type: string; re: RegExp; captures?: string[] }[] = [
  { type: "app-stores", re: /^src\/app\/(stores|config)(\/|$)/ },
  { type: "app-paths", re: /^src\/app\/router\/paths(\/index|\.ts)?$/ },
  { type: "app", re: /^src\/app(\/|$)/ },
  { type: "module", re: /^src\/features\/([^/]+)\//, captures: ["module"] },
  // The data model: part of core, but pure shared components may read it too.
  { type: "entities", re: /^src\/core\/entities(\/|$)/ },
  { type: "core", re: /^src\/core(\/|$)/ },
  // Pure primitives (props only). Any other shared/components/<name>/ is a complex component laid out like a module,
  // which may use the global store (owner rule, ADR-0020).
  { type: "shared-components", re: /^src\/shared\/components\/(ui|a11y|rating)(\/|$)/ },
  { type: "shared-complex", re: /^src\/shared\/components\/([^/]+)\//, captures: ["component"] },
  // Store-bound services used by several modules (catalog, processing, enhance): may use the global store (ADR-0021).
  { type: "shared-services", re: /^src\/shared\/services\/([^/]+)\//, captures: ["service"] },
  { type: "shared", re: /^src\/shared(\/|$)/ }
]

/**
 * The dependency table of ADR-0020: app → everything (modules only through their entry); a module → itself,
 * app/stores, app/config, app/router/paths, core and shared; core and shared never reach app or modules;
 * app/stores and app/config never reach modules. `"module:same"` is a module importing its own module only.
 */
export const ALLOWED: Record<string, string[]> = {
  app: [
    "app",
    "app-stores",
    "app-paths",
    "module",
    "core",
    "shared",
    "shared-components",
    "shared-complex",
    "entities",
    "shared-services"
  ],
  "app-stores": ["app-stores", "core", "shared", "shared-components", "entities"],
  "app-paths": [],
  module: [
    "module:same",
    "app-stores",
    "app-paths",
    "core",
    "shared",
    "shared-components",
    "shared-complex",
    "entities",
    "shared-services"
  ],
  core: ["core", "entities"],
  entities: ["entities", "core"],
  shared: ["shared", "core", "shared-components", "entities"],
  "shared-components": ["shared", "shared-components", "entities"],
  "shared-services": [
    "shared",
    "shared-components",
    "shared-complex",
    "shared-services",
    "entities",
    "core",
    "app-stores",
    "app-paths"
  ],
  "shared-complex": [
    "shared",
    "shared-components",
    "shared-complex",
    "entities",
    "core",
    "app-stores",
    "app-paths",
    "shared-services"
  ]
}

/** A module is reached from outside only through these files (relative to the module folder). */
export const MODULE_ENTRIES = [/^index\.ts$/, /^routes\.ts$/, /^i18n\/[^/]+\.ts$/]

/**
 * Repo-relative posix path of a file the linter is visiting.
 * @param filename - Absolute path from `context.filename`.
 * @returns The path relative to the repository root.
 */
export const relPath = (filename: string): string => relative(ROOT, filename).split(sep).join("/")

/**
 * The element a repo-relative path belongs to.
 * @param rel - Repo-relative posix path.
 * @returns `{ type, module?, ... }` or undefined when the path is not an element.
 */
export const elementOf = (rel: string): { type: string; module?: string } | undefined => {
  for (const { type, re, captures = [] } of ELEMENTS) {
    const m = re.exec(rel)
    if (m) return { type, ...Object.fromEntries(captures.map((c, i) => [c, m[i + 1]])) }
  }
  return undefined
}

/**
 * Repo-relative path an import specifier points to (`@/` alias or relative); bare packages are not elements.
 * @param source - Module specifier.
 * @param filename - Absolute path of the importing file.
 * @returns The repo-relative posix path, or undefined for a package.
 */
export const resolveSpecifier = (source: string, filename: string): string | undefined => {
  const abs = source.startsWith("@/")
    ? resolve(ROOT, "src", source.slice(2))
    : source.startsWith(".")
      ? resolve(dirname(filename), source)
      : undefined
  return abs && relPath(isFolder(abs) ? `${abs}/index` : abs)
}

/**
 * Whether an import target is a folder (resolved through its index file). Targets that do not exist on disk count as
 * folders when their last segment has no dot (`@/features/export`, `.../routes`), as files otherwise.
 * @param abs - Absolute path without extension handling.
 * @returns True for a folder import.
 */
const isFolder = (abs: string): boolean => {
  if (existsSync(abs)) return statSync(abs).isDirectory()
  if ([".ts", ".tsx", ".js", ".mjs"].some(ext => existsSync(abs + ext))) return false
  return !abs.split("/").at(-1)?.includes(".")
}

/**
 * Module specifier of an import-like node.
 * @param node - ImportDeclaration, Export*Declaration or ImportExpression.
 * @returns The specifier string, or undefined when the node has no static source.
 */
export const sourceOf = (node: AstNode): string | undefined =>
  typeof node.source?.value === "string" ? node.source.value : undefined

// ---- Data for rules/structure.ts (folder-structure rulebook; rules are enabled after the codemods) ----

/** Kind folders and the suffix every file in them carries (`constants/<topic>.constants.ts`, ...). */
export const KIND_FOLDERS: Record<string, string> = {
  constants: "constants",
  types: "types",
  helpers: "helpers",
  services: "service",
  stores: "store",
  schemas: "schema",
  contexts: "context"
}

/** Line limit per file, and for `pages/*Page.tsx`. Blank and comment-only lines are not counted. */
export const MAX_LINES = 300
export const MAX_PAGE_LINES = 120

/**
 * Files that are permanently over the limit because they are data, not logic. Matched on the repo-relative path.
 * Both the current (`.constant.ts`, `i18n/`) and the target (`.constants.ts`, `locales/`) names are listed.
 */
export const DATA_EXEMPT: { re: RegExp; reason: string }[] = [
  { re: /^src\/core\/render\/constants\/[^/]*shaders[^/]*\.ts$/, reason: "shader source strings (GLSL/WGSL)" },
  { re: /\/(locales|i18n)\/(en|id)\.ts$/, reason: "message catalogues: one key per line" },
  { re: /^src\/core\/codecs\/.*\/vendor\//, reason: "vendored third-party code and its typings" },
  { re: /\.d\.ts$/, reason: "type declarations" }
]

/**
 * Files over `MAX_LINES` today that still have to be split (seeded from the 25 non-data files > 300 lines at
 * HEAD ce9fd18). Entries are file STEMS, not paths: the extension and the kind suffix (`.service`, `.store`,
 * `.helper(s)`, `.constant(s)`, `.type(s)` ...) are ignored, because the codemods rename files. `webgl-renderer`
 * covers `webgl-renderer.service.ts`; `ImageGrid` covers `ImageGrid.tsx`. Delete an entry when its file is split;
 * the list only shrinks. A stem matches in every folder, so keep stems specific.
 */
export const PENDING: string[] = [
  "webgpu-renderer",
  "webgl-renderer",
  "export",
  "linear-image",
  "import-images",
  "preview-loader",
  "photo-match",
  "storage",
  "project",
  "filesystem-api",
  "raw-decoder",
  "ImageGrid",
  "stores",
  "editor",
  "TopNavbar",
  "thumbnail",
  "mcp-tools",
  "Filmstrip",
  "CompareView",
  "PresetsPanel",
  "export-photo",
  "exif-writer",
  "retouch",
  "ai-mask",
  "source-tile-cache"
]

const DEEP_BASELINE_FILE = resolve(ROOT, "oxlint/deep-import-baseline.json")
/**
 * Deep imports that predate `rona/no-deep-import` (file -> specifiers): name clashes, worker-safe paths, names a unit
 * entry does not export yet, imports kept direct to avoid a cycle. `node scripts/deep-import-baseline.ts` rewrites it
 * and refuses to add entries, so the list only shrinks.
 */
export const DEEP_IMPORT_BASELINE: Record<string, string[]> = existsSync(DEEP_BASELINE_FILE)
  ? (JSON.parse(readFileSync(DEEP_BASELINE_FILE, "utf8")) as Record<string, string[]>)
  : {}
