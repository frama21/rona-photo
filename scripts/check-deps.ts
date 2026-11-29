// Forbidden-dependency guard (SRS-ARC-013, REQ-SEC-005): no Radix, no TanStack; and no `asChild` (SRS-UIK-003 —
// composition is done with Base UI's `render` prop).
// ponytail: ratchet — scripts/guards-baseline.json lists what still exists today;
// anything NEW fails. Empty the list (P2) to make it a hard ban.
import { readFileSync, readdirSync } from "node:fs"

export const FORBIDDEN = [/^radix-ui$/, /^@radix-ui\//, /^@tanstack\//, /^reka-ui$/]

/**
 * Package name of an import specifier, or null for relative/alias paths.
 * @param spec - The import specifier.
 * @returns The package name, or null.
 */
export function pkgName(spec: string): string | null {
  if (spec.startsWith(".") || spec.startsWith("@/") || spec.startsWith("@app") || spec.startsWith("@features"))
    return null
  const p = spec.split("/")
  return spec.startsWith("@") ? p.slice(0, 2).join("/") : p[0]
}

/** One JSX attribute before `asChild`: a name with an optional `"…"` or `{…}` value. */
const JSX_ATTR = String.raw`\s+[\w-]+(?:=(?:"[^"]*"|\{[^}]*\}))?`
const AS_CHILD = new RegExp(String.raw`<[A-Za-z][\w.]*(?:${JSX_ATTR})*\s+asChild\b`, "g")

/**
 * `asChild` used as a JSX prop (comments and prose mentioning it do not count).
 * @param source - A source file's text.
 * @returns How many JSX elements use `asChild`.
 */
export function asChildUses(source: string): number {
  return (source.match(AS_CHILD) ?? []).length
}

/**
 * Forbidden names not covered by the baseline (sorted, unique).
 * @param names - Package names in use.
 * @param baseline - Names allowed for now.
 * @returns The violating names.
 */
export function findViolations(names: string[], baseline: string[]): string[] {
  return [...new Set(names)]
    .filter(n => FORBIDDEN.some(r => r.test(n)) && !baseline.includes(n))
    .sort((a, b) => (a < b ? -1 : Number(a > b)))
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const pkg = JSON.parse(readFileSync("package.json", "utf8"))
  const baseline = JSON.parse(readFileSync("scripts/guards-baseline.json", "utf8")).forbiddenDeps
  const names: string[] = Object.keys({ ...pkg.dependencies, ...pkg.devDependencies })
  const asChild: string[] = []
  for (const f of readdirSync("src", { recursive: true, encoding: "utf8" })) {
    if (!/\.(ts|tsx)$/.test(f)) continue
    const src = readFileSync(`src/${f}`, "utf8")
    if (asChildUses(src)) asChild.push(`src/${f}`)
    for (const m of src.matchAll(/(?:from|import)\s*(?:\(\s*)?["']([^"']+)["']/g)) {
      const n = pkgName(m[1])
      if (n) names.push(n)
    }
  }
  const bad = findViolations(names, baseline)
  const legacy = [...new Set(names)].filter(n => baseline.includes(n)).length
  console.log(`forbidden deps: ${legacy} legacy (baseline), ${bad.length} new`)
  console.log(`asChild: ${asChild.length} file(s)`)
  if (bad.length || asChild.length) {
    if (bad.length) console.error(`FAIL new forbidden dependencies: ${bad.join(", ")}`)
    if (asChild.length) console.error(`FAIL asChild is banned (use render): ${asChild.join(", ")}`)
    process.exit(1)
  }
}
