// Import-cycle guard (SRS-ARC-005). Type-only imports are ignored (.madgerc).
// ponytail: ratchet — cycles already in guards-baseline.json are tolerated until P1 fixes them.
import { readFileSync } from "node:fs"
import ts from "@typescript/typescript6"
import madge from "madge"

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
  // madge needs the JavaScript compiler API (TypeScript 7 has none), so it gets the parsed tsconfig as an object.
  const parsed = ts.getParsedCommandLineOfConfigFile(
    "tsconfig.app.json",
    {},
    {
      ...ts.sys,
      onUnRecoverableConfigFileDiagnostic: d => {
        throw new Error(ts.flattenDiagnosticMessageText(d.messageText, "\n"))
      }
    }
  )
  const graph = await madge("src", {
    fileExtensions: ["ts", "tsx"],
    tsConfig: { compilerOptions: parsed?.options },
    detectiveOptions: { ts: { skipTypeImports: true }, tsx: { skipTypeImports: true } }
  })
  const cycles = graph.circular()
  const bad = newCycles(cycles, baseline)
  console.log(`import cycles: ${cycles.length} total, ${cycles.length - bad.length} baselined, ${bad.length} new`)
  if (bad.length) {
    console.error("FAIL new import cycles:\n  " + bad.join("\n  "))
    process.exit(1)
  }
}
