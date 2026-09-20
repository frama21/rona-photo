// i18n literal guard (SRS-I18-001): user-facing text must come from the typed catalogue, not from JSX text or
// accessibility/text attributes. Counts literals per file with the TypeScript parser and fails when a file gains any
// (or a new file has any). The baseline (scripts/i18n-literals-baseline.json) is a ratchet: it shrinks as features are
// extracted (WP-2.8) and reaches zero before R2 ships. `--update` may only lower it.
import { readdirSync, readFileSync, statSync, writeFileSync } from "node:fs"
import { join } from "node:path"
import ts from "typescript"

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

/** Files that may hold literals: tests, dev-only tools (English only, and their copy must not ship in the catalogues —
 * `check:dist`) and the i18n catalogues themselves. */
export const EXCLUDED = [
  /\/__tests__\//,
  /^src\/test\//,
  /^src\/shared\/i18n\//,
  /\.stories\.tsx$/, // component docs, not shipped
  /^src\/features\/catalog\/dev\//,
  /DeveloperSubsection\.tsx$/
]

const hasLetters = s => /\p{L}{2,}/u.test(s)

/** Literals in one source text: [{ line, text }]. */
export function findLiterals(source, fileName = "x.tsx") {
  const sf = ts.createSourceFile(fileName, source, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX)
  const out = []
  const push = (node, text) => {
    const { line } = sf.getLineAndCharacterOfPosition(node.getStart())
    out.push({ line: line + 1, text: text.trim().slice(0, 40) })
  }
  const visit = node => {
    if (ts.isJsxText(node)) {
      const text = node.getText().replace(/\s+/g, " ").trim()
      // entities and punctuation-only fragments are not copy
      if (hasLetters(text.replace(/&\w+;/g, ""))) push(node, text)
    } else if (ts.isJsxAttribute(node) && TEXT_ATTRS.has(node.name.getText()) && node.initializer) {
      const init = node.initializer
      if (ts.isStringLiteral(init) && hasLetters(init.text)) push(init, init.text)
      else if (
        ts.isJsxExpression(init) &&
        init.expression &&
        (ts.isStringLiteral(init.expression) || ts.isNoSubstitutionTemplateLiteral(init.expression)) &&
        hasLetters(init.expression.text)
      )
        push(init, init.expression.text)
      else if (ts.isJsxExpression(init) && init.expression && ts.isTemplateExpression(init.expression))
        push(init, init.expression.getText())
    }
    ts.forEachChild(node, visit)
  }
  visit(sf)
  return out
}

/** Files whose count grew past the baseline (or that are new with literals). */
export function regressions(counts, baseline) {
  return Object.entries(counts)
    .filter(([file, n]) => n > (baseline[file] ?? 0))
    .map(([file, n]) => `${file}: ${n} literal(s), baseline ${baseline[file] ?? 0}`)
}

function walk(dir, out = []) {
  for (const name of readdirSync(dir)) {
    const p = join(dir, name)
    if (statSync(p).isDirectory()) walk(p, out)
    else if (name.endsWith(".tsx")) out.push(p)
  }
  return out
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const counts = {}
  for (const file of walk("src")) {
    if (EXCLUDED.some(re => re.test(file))) continue
    const n = findLiterals(readFileSync(file, "utf8"), file).length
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
        "FAIL move user-facing text into the catalogue (src/shared/i18n/locales/en.ts)\n  " + bad.join("\n  ")
      )
      process.exit(1)
    }
  }
}
