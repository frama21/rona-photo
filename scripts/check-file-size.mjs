// File-size ratchet (SRS-ARC-009, PRD P-03): no source file over 400 lines unless it is baselined, and a baselined file may not grow.
// scripts/guards-baseline.json > oversizedFiles maps path -> line count at the time it was waived; splitting a file removes its entry.
import { readFileSync, readdirSync } from "node:fs"

export const MAX_LINES = 400

/** Violations: a file over the limit that is not baselined, or a baselined one that grew. */
export function sizeViolations(counts, baseline, max = MAX_LINES) {
  const out = []
  for (const [file, n] of Object.entries(counts)) {
    if (n <= max) continue
    if (!(file in baseline)) out.push(`${file}: ${n} lines (limit ${max}, not baselined)`)
    else if (n > baseline[file]) out.push(`${file}: grew ${baseline[file]} -> ${n} lines`)
  }
  return out.sort()
}

/** Baselined files that are now within the limit (their entry can be deleted). */
export function resolved(counts, baseline, max = MAX_LINES) {
  return Object.keys(baseline).filter(f => (counts[f] ?? 0) <= max)
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const counts = {}
  for (const f of readdirSync("src", { recursive: true })) {
    if (!/\.(ts|tsx)$/.test(f) || /\.test\.|__tests__|\.d\.ts$|^test\/|^shared\/i18n\/locales\//.test(f)) continue // message catalogues are data, one key per line (ADR-0016)
    counts[`src/${f}`] = readFileSync(`src/${f}`, "utf8").split("\n").length
  }
  if (process.argv.includes("--update")) {
    const cfg = JSON.parse(readFileSync("scripts/guards-baseline.json", "utf8"))
    cfg.oversizedFiles = Object.fromEntries(
      Object.entries(counts)
        .filter(([, n]) => n > MAX_LINES)
        .sort()
    )
    console.log(JSON.stringify(cfg.oversizedFiles, null, 1))
    import("node:fs").then(fs =>
      fs.writeFileSync("scripts/guards-baseline.json", JSON.stringify(cfg, null, 2) + "\n")
    )
  } else {
    const baseline = JSON.parse(readFileSync("scripts/guards-baseline.json", "utf8")).oversizedFiles ?? {}
    const bad = sizeViolations(counts, baseline)
    const done = resolved(counts, baseline)
    console.log(
      `file size: ${Object.values(counts).filter(n => n > MAX_LINES).length} files over ${MAX_LINES} lines, ${Object.keys(baseline).length} baselined`
    )
    if (done.length) console.log(`  now within the limit (remove from the baseline): ${done.join(", ")}`)
    if (bad.length) {
      console.error("FAIL\n  " + bad.join("\n  "))
      process.exit(1)
    }
  }
}
