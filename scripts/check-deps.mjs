// Forbidden-dependency guard (SRS-ARC-013, REQ-SEC-005): no Radix, no TanStack.
// ponytail: ratchet — scripts/guards-baseline.json lists what still exists today;
// anything NEW fails. Empty the list (P2) to make it a hard ban.
import { readFileSync, readdirSync } from "node:fs"

export const FORBIDDEN = [/^radix-ui$/, /^@radix-ui\//, /^@tanstack\//, /^reka-ui$/]

/** Package name of an import specifier, or null for relative/alias paths. */
export function pkgName(spec) {
  if (spec.startsWith(".") || spec.startsWith("@/") || spec.startsWith("@app") || spec.startsWith("@features"))
    return null
  const p = spec.split("/")
  return spec.startsWith("@") ? p.slice(0, 2).join("/") : p[0]
}

/** Forbidden names not covered by the baseline (sorted, unique). */
export function findViolations(names, baseline) {
  return [...new Set(names)].filter(n => FORBIDDEN.some(r => r.test(n)) && !baseline.includes(n)).sort()
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const pkg = JSON.parse(readFileSync("package.json", "utf8"))
  const baseline = JSON.parse(readFileSync("scripts/guards-baseline.json", "utf8")).forbiddenDeps
  const names = Object.keys({ ...pkg.dependencies, ...pkg.devDependencies })
  for (const f of readdirSync("src", { recursive: true })) {
    if (!/\.(ts|tsx)$/.test(f)) continue
    const src = readFileSync(`src/${f}`, "utf8")
    for (const m of src.matchAll(/(?:from|import)\s*\(?\s*["']([^"']+)["']/g)) {
      const n = pkgName(m[1])
      if (n) names.push(n)
    }
  }
  const bad = findViolations(names, baseline)
  const legacy = [...new Set(names)].filter(n => baseline.includes(n)).length
  console.log(`forbidden deps: ${legacy} legacy (baseline), ${bad.length} new`)
  if (bad.length) {
    console.error(`FAIL new forbidden dependencies: ${bad.join(", ")}`)
    process.exit(1)
  }
}
