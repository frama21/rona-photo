// i18n literal guard (SRS-I18-001): user-facing text must come from the typed catalogue, not from JSX text or
// accessibility/text attributes. Counts literals per file with the TypeScript parser and fails when a file gains any
// (or a new file has any). The baseline (scripts/i18n-literals-baseline.json) is a ratchet: it shrinks as features are
// extracted (WP-2.8) and reaches zero before R2 ships. `--update` may only lower it.
import { readdirSync, readFileSync, statSync, writeFileSync } from "node:fs"
import { join } from "node:path"
import * as ts from "typescript/unstable/ast"
import { parse, parseSources } from "./ts-parse.ts"

/**
 * Orders two strings by UTF-16 code units, like the default `sort()`: stable across locales and runtimes.
 * @param a - First string.
 * @param b - Second string.
 * @returns Negative, zero or positive.
 */
const byCode = (a: string, b: string): number => Number(a > b) - Number(a < b)

/** A user-visible literal candidate: the node holding it and its text. */
type Copy = [ts.Node, string]

/** Attributes whose string value a user reads or hears. */
export const TEXT_ATTRS = new Set([
  "aria-label",
  "aria-description",
  "aria-placeholder",
  "title",
  "placeholder",
  "alt",
  "label"
])

/** Object properties that hold copy a user reads (`{ label: "Rotate left" }`, toast `title`/`description`, tooltips). */
export const COPY_PROPS = new Set([
  "label",
  "title",
  "description",
  "placeholder",
  "hint",
  "text",
  "message",
  "caption",
  "tooltip"
])

/**
 * Files that may hold literals: tests, dev-only tools (English only, and their copy must not ship in the catalogues —
 * `check:dist`) and the i18n catalogues themselves.
 */
export const EXCLUDED = [
  /\/(__tests__|tests)\//,
  /^src\/test\//,
  /^src\/shared\/i18n\//,
  /\.stories\.tsx$/, // component docs, not shipped
  /^src\/shared\/services\/catalog\/dev\//,
  /^src\/core\/(?!storage\/)/, // data labels are English by design; the UI maps them with labelOf (develop/helpers/labels.helpers.ts)
  /^src\/app\/services\/mcp-bridge\//, // error and result text for the MCP caller (the AI agent), English by design; the user sees only the toasts
  /^src\/app\/stores\//, // history entry names are stored project data, English by design
  /^src\/app\/main\.tsx$/,
  /DeveloperSubsection\.tsx$/
]

/** Copy that is the same in every language: key caps, storage backends, units, code-like values. */
export const UNTRANSLATED = new Set([
  "Ctrl",
  "Alt",
  "OPFS",
  "IndexedDB",
  "px",
  "MP",
  "true / false",
  "8-bit",
  "16-bit",
  "WebGPU",
  "WebGL2"
])

/** English keys of `develop/constants/labels.constants.ts`: engine data labels that a file renders through `labelOf` are translated. */
let engineLabels: Set<string> | null = null
/**
 * Engine labels translated through `labelOf` (read once from labels.ts), which are not raw copy.
 * @returns The label keys.
 */
function engineLabelKeys(): Set<string> {
  if (engineLabels) return engineLabels
  // No try/catch: a moved label table must fail this guard loudly, not silently flag every translated label.
  const src = readFileSync("src/features/develop/constants/labels.constants.ts", "utf8")
  engineLabels = new Set([...src.matchAll(/^\s*"?([A-Za-z][A-Za-z &'-]*)"?:\s*"[a-z]/gm)].map(m => m[1])) // NOSONAR: one trusted repo file, no nested quantifiers
  if (engineLabels.size === 0) throw new Error("check-i18n-literals: no engine labels in labels.constants.ts")
  return engineLabels
}

/**
 * The copy candidates in a JSX text attribute's initializer.
 * @param init - The attribute's initializer.
 * @returns `[node, text]` pairs (at most one).
 */
function attributeCopy(init: ts.JsxAttributeValue): Copy[] {
  if (ts.isStringLiteral(init)) return hasLetters(init.text) ? [[init, init.text]] : []
  if (!ts.isJsxExpression(init) || !init.expression) return []
  const e = init.expression
  if ((ts.isStringLiteral(e) || ts.isNoSubstitutionTemplateLiteral(e)) && hasLetters(e.text))
    return [[init, e.text]]
  if (ts.isTemplateExpression(e)) return [[init, e.getText()]]
  return []
}

/**
 * The copy candidate in a copy property's value (`label: "Rotate left"`).
 * @param v - The property's initializer.
 * @returns `[node, text]` pairs (at most one).
 */
function propertyCopy(v: ts.Expression): Copy[] {
  if ((ts.isStringLiteral(v) || ts.isNoSubstitutionTemplateLiteral(v)) && hasLetters(v.text)) return [[v, v.text]]
  if (ts.isTemplateExpression(v) && templateHasLetters(v)) return [[v, v.getText()]]
  return []
}

/**
 * Whether a conditional/template expression is the root of a chain rendered as JSX text or a text attribute.
 * @param node - The conditional or template expression.
 * @returns True when its strings are user-visible.
 */
function isJsxCopyRoot(node: ts.Node): boolean {
  // climb to the root of a conditional chain / parentheses, then require a JSX expression container
  let root: ts.Node = node
  while (
    root.parent &&
    (ts.isParenthesizedExpression(root.parent) ||
      (ts.isConditionalExpression(root.parent) && root.parent.condition !== root))
  )
    root = root.parent
  const container = root.parent
  const inJsx =
    container &&
    ts.isJsxExpression(container) &&
    !(ts.isJsxAttribute(container.parent) && !TEXT_ATTRS.has(container.parent.name.getText()))
  return Boolean(inJsx) && root === node
}

/**
 * Collects string literals from every branch of a conditional expression.
 * @param n - The expression to inspect.
 * @param strings - Receives `[node, text]` pairs.
 * @returns The same `strings` array.
 */
function branchStrings(n: ts.Expression, strings: Copy[] = []): Copy[] {
  if (ts.isConditionalExpression(n)) {
    branchStrings(n.whenTrue, strings)
    branchStrings(n.whenFalse, strings)
  } else if (ts.isParenthesizedExpression(n)) branchStrings(n.expression, strings)
  else if (ts.isStringLiteral(n) || ts.isNoSubstitutionTemplateLiteral(n)) {
    if (hasLetters(n.text)) strings.push([n, n.text])
  } else if (ts.isTemplateExpression(n) && templateHasLetters(n)) strings.push([n, n.getText()])
  return strings
}

/**
 * The user-visible literals held directly by a node (JSX text, text attributes, toast/label strings).
 * @param node - The node to inspect.
 * @returns `[node, text]` pairs to record.
 */
function copyIn(node: ts.Node): Copy[] {
  if (ts.isJsxText(node)) {
    const text = node.getText().replace(/\s+/g, " ").trim()
    // entities and punctuation-only fragments are not copy
    return hasLetters(text.replace(/&\w+;/g, "")) ? [[node, text]] : []
  }
  if (ts.isJsxAttribute(node) && TEXT_ATTRS.has(node.name.getText()) && node.initializer)
    return attributeCopy(node.initializer)
  // `{ label: "Rotate left" }` and `title: "Saved"` in any .ts/.tsx (toasts, tables, menus)
  if (ts.isPropertyAssignment(node) && COPY_PROPS.has(node.name.getText())) return propertyCopy(node.initializer)
  // `{cond ? "Collapse" : "Expand"}` (also nested) and `{`Import ${n}`}` as JSX text or a text attribute
  if ((ts.isConditionalExpression(node) || ts.isTemplateExpression(node)) && isJsxCopyRoot(node))
    return branchStrings(node)
  return []
}

/**
 * A template literal is copy only if its fixed parts hold words (`${n}%` is not).
 * @param n - The template expression.
 * @returns True when its fixed text contains words.
 */
const templateHasLetters = (n: ts.TemplateExpression): boolean =>
  hasLetters([n.head.text, ...n.templateSpans.map(sp => sp.literal.text)].join(" "))

/**
 * Whether a text contains a word (two or more letters).
 * @param s - The text.
 * @returns True when it does.
 */
const hasLetters = (s: string): boolean => /\p{L}{2,}/u.test(s)

/**
 * Literals in one source text: [{ line, text }].
 * @param source - The source text.
 * @param fileName - Its name, for the parser (`.ts` is parsed as TS: in TSX mode a generic arrow reads as JSX text).
 * @param tree - Its syntax tree, when the caller parsed it already (many files at once).
 * @returns The untranslated literals found.
 */
export async function findLiterals(
  source: string,
  fileName = "x.tsx",
  tree?: ts.SourceFile
): Promise<{ line: number; text: string }[]> {
  const sf = tree ?? (await parse(fileName, source))
  const out: { line: number; text: string }[] = []
  // A label table split out of its component (ADR-0021: `*.constants.ts`) is rendered through that component's labelOf.
  const usesLabelOf = /\blabelOf\(/.test(source) || fileName.endsWith(".constants.ts")
  const lines = source.split("\n")
  /**
   * Records a literal unless it is allowed or marked `i18n-ignore` on its line.
   * @param node - The node holding the text.
   * @param text - The literal text.
   */
  const push = (node: ts.Node, text: string) => {
    const clean = text.trim()
    if (UNTRANSLATED.has(clean) || (usesLabelOf && engineLabelKeys().has(clean))) return
    const { line } = sf.getLineAndCharacterOfPosition(node.getStart())
    if (/i18n-ignore/.test(lines[line] ?? "")) return // an explained exception, on the same line
    out.push({ line: line + 1, text: text.trim().slice(0, 40) })
  }
  /**
   * Walks the tree and records user-visible literals (JSX text, text attributes, toast/label strings).
   * @param node - The node to inspect.
   */
  const visit = (node: ts.Node): void => {
    for (const [n, text] of copyIn(node)) push(n, text)
    node.forEachChild(visit)
  }
  visit(sf)
  return out
}

/**
 * Files whose count grew past the baseline (or that are new with literals).
 * @param counts - Literal count per file.
 * @param baseline - Allowed count per file.
 * @returns One message per regressed file.
 */
export function regressions(counts: Record<string, number>, baseline: Record<string, number>): string[] {
  return Object.entries(counts)
    .filter(([file, n]) => n > (baseline[file] ?? 0))
    .map(([file, n]) => `${file}: ${n} literal(s), baseline ${baseline[file] ?? 0}`)
}

/**
 * Collects every .ts/.tsx source file (not .d.ts) under a directory.
 * @param dir - The directory to walk.
 * @param out - Accumulator for the recursion.
 * @returns The file paths.
 */
function walk(dir: string, out: string[] = []): string[] {
  // Sorted: the baseline file keeps this order, and bun does not return names sorted.
  for (const name of readdirSync(dir).sort(byCode)) {
    const p = join(dir, name)
    if (statSync(p).isDirectory()) walk(p, out)
    else if (/\.tsx?$/.test(name) && !name.endsWith(".d.ts")) out.push(p)
  }
  return out
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const counts: Record<string, number> = {}
  const sources = walk("src")
    .filter(file => !EXCLUDED.some(re => re.test(file)))
    .map(file => ({ file, text: readFileSync(file, "utf8") }))
  const trees = await parseSources(sources)
  for (const [i, { file, text }] of sources.entries()) {
    const n = (await findLiterals(text, file, trees[i])).length
    if (n) counts[file] = n
  }
  const total = Object.values(counts).reduce((a, b) => a + b, 0)
  const path = "scripts/i18n-literals-baseline.json"
  if (process.argv.includes("--update")) {
    writeFileSync(path, JSON.stringify(counts, null, 2) + "\n")
    console.log(`i18n baseline updated: ${total} literal(s) in ${Object.keys(counts).length} file(s)`)
  } else {
    const baseline = JSON.parse(readFileSync(path, "utf8"))
    const bad = regressions(counts, baseline)
    console.log(`i18n literals: ${total} in ${Object.keys(counts).length} file(s), ${bad.length} over baseline`)
    if (bad.length) {
      console.error(
        "FAIL move user-facing text into the catalogue (the owning locales/en.ts part)\n  " + bad.join("\n  ")
      )
      process.exit(1)
    }
  }
}
