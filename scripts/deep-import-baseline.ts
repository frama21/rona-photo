// Rewrites oxlint/deep-import-baseline.json from the current `rona/no-deep-import` hits (ADR-0053). The baseline only
// shrinks: a hit that is not already listed is a new deep import, printed and refused. `--init` accepts every hit.
import { execFileSync } from "node:child_process"
import { existsSync, readFileSync, writeFileSync } from "node:fs"
import { resolve } from "node:path"

/**
 * Orders two strings by UTF-16 code units, like the default `sort()`: stable across locales and runtimes.
 * @param a - First string.
 * @param b - Second string.
 * @returns Negative, zero or positive.
 */
const byCode = (a: string, b: string): number => Number(a > b) - Number(a < b)

const FILE = "oxlint/deep-import-baseline.json"
const old: Record<string, string[]> = existsSync(FILE) ? JSON.parse(readFileSync(FILE, "utf8")) : {}

/**
 * Every deep import oxlint reports with an empty baseline.
 * @returns File -> sorted specifiers.
 */
function currentHits(): Record<string, string[]> {
  writeFileSync(FILE, "{}\n")
  let out = ""
  try {
    out = execFileSync(
      resolve("node_modules/.bin/oxlint"),
      ["-c", "oxlint/structure-rules.oxlintrc.json", "-f", "unix", "src"],
      {
        encoding: "utf8"
      }
    )
  } catch (err) {
    out = (err as { stdout?: string }).stdout ?? ""
  } finally {
    writeFileSync(FILE, `${JSON.stringify(old, null, 2)}\n`)
  }
  const hits: Record<string, string[]> = {}
  for (const m of out.matchAll(/^(src\/[^:]+):\d+:\d+: Import "([^"]+)" reaches past/gm)) {
    hits[m[1]] ??= []
    hits[m[1]].push(m[2])
  }
  for (const k of Object.keys(hits)) hits[k] = [...new Set(hits[k])].sort(byCode)
  return hits
}

const hits = currentHits()
const added = Object.entries(hits).flatMap(([f, specs]) =>
  specs.filter(s => !old[f]?.includes(s)).map(s => `${f}: ${s}`)
)
if (added.length && !process.argv.includes("--init")) {
  console.error(`new deep imports (import the folder's barrel instead):\n  ${added.join("\n  ")}`)
  process.exit(1)
}
const sorted = Object.fromEntries(Object.entries(hits).sort(([a], [b]) => a.localeCompare(b)))
writeFileSync(FILE, `${JSON.stringify(sorted, null, 2)}\n`)
/**
 * Number of listed imports.
 * @param b - A baseline.
 * @returns The count.
 */
const count = (b: Record<string, string[]>) => Object.values(b).reduce((n, s) => n + s.length, 0)
console.log(`deep-import baseline: ${count(sorted)} (was ${count(old)})`)
