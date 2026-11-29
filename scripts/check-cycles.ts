// Import-cycle guard (SRS-ARC-005). Type-only imports are ignored (.madgerc).
// ponytail: ratchet — cycles already in guards-baseline.json are tolerated until P1 fixes them.
import { readFileSync } from "node:fs"
import { execFileSync } from "node:child_process"

/**
 * Cycles (as "a > b" strings) that are not in the baseline.
 * @param cycles - Import cycles found by madge.
 * @param baseline - Known cycles, as strings.
 * @returns The new cycles.
 */
export function newCycles(cycles: string[][], baseline: string[]): string[] {
  return cycles.map(c => c.join(" > ")).filter(c => !baseline.includes(c))
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const baseline = JSON.parse(readFileSync("scripts/guards-baseline.json", "utf8")).cycles
  let out = "[]"
  try {
    out = execFileSync("npx", ["madge", "--circular", "--json", "src"], { encoding: "utf8" }) // NOSONAR: dev/CI script, npx resolved from PATH
  } catch (e) {
    out = (e as { stdout?: string }).stdout || "[]" // madge exits 1 when it finds cycles
  }
  const cycles = JSON.parse(out)
  const bad = newCycles(cycles, baseline)
  console.log(`import cycles: ${cycles.length} total, ${cycles.length - bad.length} baselined, ${bad.length} new`)
  if (bad.length) {
    console.error("FAIL new import cycles:\n  " + bad.join("\n  "))
    process.exit(1)
  }
}
