// Coverage ratchet (SRS-NFR-022): per-area line coverage may not drop below scripts/coverage-baseline.json.
// Areas follow the SRS floors (engine + shared-lib 90 %, stores 80 %, hooks 70 %, UI 60 %); the floors are goals,
// the baseline is the gate. Run `pnpm test:coverage` first; `--update` rewrites the baseline (raise-only by review).
import { readFileSync, writeFileSync } from "node:fs"

/** First matching area wins, so order matters (hooks before UI, stores before everything else). */
export const AREAS: [string, RegExp][] = [
  ["hooks", /\/use-[^/]+\.tsx?$/],
  // app/stores minus the catalog services, which are feature logic that happens to live beside the store (ADR-0020).
  ["stores", /^src\/app\/stores\//],
  ["engine", /^src\/(core\/(?!storage\/)|shared\/entities\/)/],
  [
    "shared-lib",
    /^src\/(shared\/(helpers|hooks|constants|types)\/|shared\/services\/[^/]+$|core\/storage\/|app\/config\/)/
  ],
  // A component's own constants/types/helpers/services (.ts, ADR-0021) count with it.
  [
    "ui",
    new RegExp(
      String.raw`^src\/(${[
        String.raw`shared\/components\/.*\.tsx?`,
        String.raw`features\/[^/]+\/components\/.*\.ts`,
        String.raw`app\/(modals|providers|router\/layouts)\/.*\.ts`,
        String.raw`(app|features)\/.*\.tsx`
      ].join("|")})$`
    )
  ],
  ["feature-logic", /^src\/(features|shared\/services)\//]
]
export const FLOORS: Record<string, number> = { engine: 90, "shared-lib": 90, stores: 80, hooks: 70, ui: 60 }

/**
 * Aggregates a vitest json-summary into { area: { lines, covered, total } } percentages.
 * @param summary - The vitest json-summary report.
 * @param root - The repo root, stripped from file paths.
 * @returns Line coverage per area.
 */
export function byArea(
  summary: Record<string, { lines: { covered: number; total: number } }>,
  root = process.cwd()
): Record<string, number> {
  const acc: Record<string, { covered: number; total: number }> = {}
  for (const [file, s] of Object.entries(summary)) {
    if (file === "total") continue
    const rel = file.replace(root + "/", "")
    const area = AREAS.find(([, re]) => re.test(rel))?.[0] ?? "other"
    const a = (acc[area] ??= { covered: 0, total: 0 })
    a.covered += s.lines.covered
    a.total += s.lines.total
  }
  return Object.fromEntries(
    Object.entries(acc).map(([k, v]) => [k, Number(((100 * v.covered) / Math.max(1, v.total)).toFixed(1))])
  )
}

/**
 * Areas whose coverage fell more than `slack` points below the baseline.
 * @param current - Coverage per area now.
 * @param baseline - The recorded coverage per area.
 * @param slack - Allowed drop in percentage points.
 * @returns One message per regressed area.
 */
export function regressions(
  current: Record<string, number>,
  baseline: Record<string, number>,
  slack = 0.3
): string[] {
  return Object.entries(baseline)
    .filter(([k, b]) => (current[k] ?? 0) < b - slack)
    .map(([k, b]) => `${k}: ${current[k] ?? 0}% < baseline ${b}%`)
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const cur = byArea(JSON.parse(readFileSync("coverage/coverage-summary.json", "utf8")))
  if (process.argv.includes("--update")) {
    writeFileSync("scripts/coverage-baseline.json", JSON.stringify(cur, null, 2) + "\n")
    console.log("baseline updated", cur)
  } else {
    const base = JSON.parse(readFileSync("scripts/coverage-baseline.json", "utf8"))
    for (const [k, v] of Object.entries(cur))
      console.log(
        `coverage ${k.padEnd(14)} ${String(v).padStart(5)}%  (baseline ${base[k] ?? "-"}, floor ${FLOORS[k] ?? "-"})`
      )
    const bad = regressions(cur, base)
    if (bad.length) {
      console.error("FAIL coverage regressed:\n  " + bad.join("\n  "))
      process.exit(1)
    }
  }
}
