// Bundle budget guard (SRS-NFR-005). Budgets = measured v1.3.0 gzip size + 10% (scripts/size-budget.json).
// Chunk names are matched by prefix because Vite adds a content hash.
import { readFileSync, readdirSync } from "node:fs"
import { gzipSync } from "node:zlib"

/**
 * Chunks whose gzip size exceeds their budget.
 * @param sizes - Gzip size per chunk prefix.
 * @param budgets - Budget per chunk prefix.
 * @returns One message per chunk over budget.
 */
export function overBudget(sizes: Record<string, number>, budgets: Record<string, number>): string[] {
  return Object.entries(budgets)
    .filter(([prefix, max]) => (sizes[prefix] ?? 0) > max)
    .map(([prefix, max]) => `${prefix}: ${sizes[prefix]} B gzip > ${max} B`)
}

/**
 * Gzip bytes of every script/modulepreload JS file the entry HTML pulls in: what a first visit downloads (PRD §3.3).
 * @param distDir - The build output directory.
 * @returns The total gzip size in bytes.
 */
export function initialJsGzip(distDir: string): number {
  const html = readFileSync(`${distDir}/index.html`, "utf8")
  const files = new Set([...html.matchAll(/(?:src|href)="\/(assets\/[^"]+\.js)"/g)].map(m => m[1]))
  return [...files].reduce((sum, f) => sum + gzipSync(readFileSync(`${distDir}/${f}`)).length, 0)
}

/**
 * Gzip size of the largest built chunk for each name prefix.
 * @param dir - The assets directory.
 * @param prefixes - Chunk name prefixes.
 * @returns Gzip bytes per prefix.
 */
export function measure(dir: string, prefixes: string[]): Record<string, number> {
  const sizes: Record<string, number> = {}
  for (const f of readdirSync(dir)) {
    const p = prefixes.find(x => f.startsWith(x + "-") && f.endsWith(".js"))
    if (p) sizes[p] = Math.max(sizes[p] ?? 0, gzipSync(readFileSync(`${dir}/${f}`)).length)
  }
  return sizes
}

/**
 * Budgeted chunks the build no longer produces (a renamed chunk would otherwise go unchecked).
 * @param sizes - Measured sizes per prefix.
 * @param budgets - Budget per chunk prefix.
 * @returns One message per missing chunk.
 */
export function missingChunks(sizes: Record<string, number>, budgets: Record<string, number>): string[] {
  return Object.keys(budgets)
    .filter(k => !(k in sizes))
    .map(k => `${k}: no chunk named ${k}-*.js (renamed? update scripts/size-budget.json)`)
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const budgets: Record<string, number> = JSON.parse(readFileSync("scripts/size-budget.json", "utf8"))
  const { __initial, ...chunkBudgets } = budgets
  const sizes = measure("dist/assets", Object.keys(chunkBudgets))
  sizes.__initial = initialJsGzip("dist")
  for (const [k, v] of Object.entries(sizes))
    console.log(`${k === "__initial" ? "initial JS (Welcome)" : k}: ${v} B gzip (budget ${budgets[k]})`)
  const bad = [...missingChunks(sizes, chunkBudgets), ...overBudget(sizes, { ...chunkBudgets, __initial })]
  if (bad.length) {
    console.error("FAIL size budgets:\n  " + bad.join("\n  "))
    process.exit(1)
  }
}
