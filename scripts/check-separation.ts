// One-kind-per-file guard (owner rule, ADR-0021): every non-exempt file holds only its role's declaration kinds, and a
// page view holds no logic. Ratchet: scripts/separation-baseline.json lists today's violations per file; a new file
// or a higher count fails. `--update` rewrites the baseline (it may only shrink, by review). The goal is an empty one.
import { readdirSync, readFileSync, statSync, writeFileSync } from "node:fs"
import { join } from "node:path"
import { violations } from "./separation-rules.ts"
import { parseSources } from "./ts-parse.ts"

const BASELINE = "scripts/separation-baseline.json"

/**
 * Every TypeScript source file below a directory.
 * @param dir - The directory.
 * @param out - Accumulator.
 * @returns Repo-relative paths.
 */
function walk(dir: string, out: string[] = []): string[] {
  for (const name of readdirSync(dir)) {
    const p = join(dir, name)
    if (statSync(p).isDirectory()) walk(p, out)
    else if (/\.tsx?$/.test(name)) out.push(p)
  }
  return out
}

/**
 * Violation counts per file.
 * @returns `{ file: count }` for files with at least one violation, plus every message.
 */
export async function scan(): Promise<{ counts: Record<string, number>; messages: string[] }> {
  const counts: Record<string, number> = {}
  const messages: string[] = []
  const sources = walk("src")
    .sort((a, b) => (a < b ? -1 : Number(a > b)))
    .map(file => ({ file, text: readFileSync(file, "utf8") }))
  const trees = await parseSources(sources)
  for (const [i, { file: f, text }] of sources.entries()) {
    const v = await violations(f, text, trees[i])
    if (v.length) {
      counts[f] = v.length
      messages.push(...v)
    }
  }
  return { counts, messages }
}

/**
 * Files over their baseline.
 * @param counts - Current counts.
 * @param baseline - Allowed counts.
 * @returns One message per regression.
 */
export function regressions(counts: Record<string, number>, baseline: Record<string, number>): string[] {
  return Object.entries(counts)
    .filter(([f, n]) => n > (baseline[f] ?? 0))
    .map(([f, n]) => `${f}: ${n} violation(s), baseline ${baseline[f] ?? 0}`)
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const { counts, messages } = await scan()
  const total = Object.values(counts).reduce((a, b) => a + b, 0)
  if (process.argv.includes("--update")) {
    writeFileSync(BASELINE, JSON.stringify(counts, null, 2) + "\n")
    console.log(`separation baseline updated: ${total} violation(s) in ${Object.keys(counts).length} file(s)`)
  } else if (process.argv.includes("--list")) {
    console.log(messages.join("\n"))
  } else {
    const baseline = JSON.parse(readFileSync(BASELINE, "utf8"))
    const bad = regressions(counts, baseline)
    console.log(
      `separation: ${total} violation(s) in ${Object.keys(counts).length} file(s), ${bad.length} over baseline`
    )
    if (bad.length) {
      console.error(
        "FAIL one kind per file (ADR-0021): split with `node scripts/split.ts <file>`\n  " + bad.join("\n  ")
      )
      process.exit(1)
    }
  }
}
