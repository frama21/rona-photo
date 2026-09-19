// Bundle budget guard (SRS-NFR-005). Budgets = measured v1.3.0 gzip size + 10% (scripts/size-budget.json).
// Chunk names are matched by prefix because Vite adds a content hash.
import { readFileSync, readdirSync } from "node:fs"
import { gzipSync } from "node:zlib"

/** Chunks whose gzip size exceeds their budget. */
export function overBudget(sizes, budgets) {
  return Object.entries(budgets)
    .filter(([prefix, max]) => (sizes[prefix] ?? 0) > max)
    .map(([prefix, max]) => `${prefix}: ${sizes[prefix]} B gzip > ${max} B`)
}

export function measure(dir, prefixes) {
  const sizes = {}
  for (const f of readdirSync(dir)) {
    const p = prefixes.find(x => f.startsWith(x + "-") && f.endsWith(".js"))
    if (p) sizes[p] = Math.max(sizes[p] ?? 0, gzipSync(readFileSync(`${dir}/${f}`)).length)
  }
  return sizes
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const budgets = JSON.parse(readFileSync("scripts/size-budget.json", "utf8"))
  const sizes = measure("dist/assets", Object.keys(budgets))
  for (const [k, v] of Object.entries(sizes)) console.log(`${k}: ${v} B gzip (budget ${budgets[k]})`)
  const bad = overBudget(sizes, budgets)
  if (bad.length) {
    console.error("FAIL over budget:\n  " + bad.join("\n  "))
    process.exit(1)
  }
}
