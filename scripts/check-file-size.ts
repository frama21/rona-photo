// File-size ratchet (SRS-ARC-009, PRD P-03): no source file over 400 lines of code unless it is baselined, and a baselined file may not grow.
// Blank and comment-only lines don't count: JSDoc is required on every function, and documenting code must not push a file over.
// scripts/guards-baseline.json > oversizedFiles maps path -> line count at the time it was waived; splitting a file removes its entry.
import { readFileSync, readdirSync, writeFileSync } from "node:fs"

export const MAX_LINES = 400

/**
 * Lines of code in a source text: blank lines and comment-only lines (starting with `//`, `/*` or `*`) are not counted.
 * @param text - The file's text.
 * @returns The number of code lines.
 */
export function codeLines(text: string): number {
  return text.split("\n").filter(line => {
    const t = line.trim()
    return t !== "" && !t.startsWith("//") && !t.startsWith("/*") && !t.startsWith("*")
  }).length
}

/**
 * Violations: a file over the limit that is not baselined, or a baselined one that grew.
 * @param counts - Line count per file.
 * @param baseline - Allowed line count per baselined file.
 * @param max - The line limit.
 * @returns One message per violation, sorted.
 */
export function sizeViolations(
  counts: Record<string, number>,
  baseline: Record<string, number>,
  max = MAX_LINES
): string[] {
  const out: string[] = []
  for (const [file, n] of Object.entries(counts)) {
    if (n <= max) continue
    if (!(file in baseline)) out.push(`${file}: ${n} lines (limit ${max}, not baselined)`)
    else if (n > baseline[file]) out.push(`${file}: grew ${baseline[file]} -> ${n} lines`)
  }
  return out.sort((a, b) => (a < b ? -1 : Number(a > b)))
}

/**
 * Baselined files that are now within the limit (their entry can be deleted).
 * @param counts - Line count per file.
 * @param baseline - Allowed line count per baselined file.
 * @param max - The line limit.
 * @returns The files whose baseline entry is no longer needed.
 */
export function resolved(
  counts: Record<string, number>,
  baseline: Record<string, number>,
  max = MAX_LINES
): string[] {
  return Object.keys(baseline).filter(f => (counts[f] ?? 0) <= max)
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const counts: Record<string, number> = {}
  for (const f of readdirSync("src", { recursive: true, encoding: "utf8" })) {
    if (
      !/\.(ts|tsx)$/.test(f) ||
      /\.test\.|__tests__|\/tests\/|\.d\.ts$|^test\/|\/i18n\/(?:locales\/|messages\/)?(?:en|id)\.ts$/.test(f)
    )
      continue // message catalogues are data, one key per line (ADR-0016)
    counts[`src/${f}`] = codeLines(readFileSync(`src/${f}`, "utf8"))
  }
  if (process.argv.includes("--update")) {
    const cfg = JSON.parse(readFileSync("scripts/guards-baseline.json", "utf8"))
    cfg.oversizedFiles = Object.fromEntries(
      Object.entries(counts)
        .filter(([, n]) => n > MAX_LINES)
        .sort((a, b) => (String(a) < String(b) ? -1 : Number(String(a) > String(b))))
    )
    console.log(JSON.stringify(cfg.oversizedFiles, null, 1))
    writeFileSync("scripts/guards-baseline.json", JSON.stringify(cfg, null, 2) + "\n")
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
