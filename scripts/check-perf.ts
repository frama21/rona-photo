// Compares the last `bun run test:perf` run (perf/baseline.json) with the accepted gates (perf/thresholds.json).
import { readFileSync } from "node:fs"

interface PerfResult {
  coldLoad: { lcpMs: number; clsMax: number }
  open10kToGridMs: number
  gridScroll: { frameP95: number; maxItemNodes: number }
  heapMB: number
}

/**
 * Metrics of one profile that exceed their gate.
 * @param result - One profile's measured results.
 * @param gate - The limits for that profile.
 * @returns One message per metric over its gate.
 */
export function overGate(result: PerfResult, gate: Record<string, number>): string[] {
  const got: Record<string, number> = {
    lcpMs: result.coldLoad.lcpMs,
    cls: result.coldLoad.clsMax,
    open10kToGridMs: result.open10kToGridMs,
    gridFrameP95: result.gridScroll.frameP95,
    maxItemNodes: result.gridScroll.maxItemNodes,
    heapMB: result.heapMB
  }
  return Object.entries(gate)
    .filter(([k, max]) => got[k] > max)
    .map(([k, max]) => `${k}: ${got[k]} > ${max}`)
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const run = JSON.parse(readFileSync("perf/baseline.json", "utf8"))
  const gates = JSON.parse(readFileSync("perf/thresholds.json", "utf8"))
  let bad = 0
  if (run.meta?.softwareGL)
    console.warn(
      `perf: measured on a software rasteriser (${run.meta.gpuRenderer}); these are not hardware numbers.`
    )
  for (const profile of ["desktop", "low-end"]) {
    const over = overGate(run[profile], gates[profile])
    console.log(`perf ${profile}: ${over.length ? "FAIL " + over.join(", ") : "ok"}`)
    bad += over.length
  }
  process.exit(bad ? 1 : 0)
}
