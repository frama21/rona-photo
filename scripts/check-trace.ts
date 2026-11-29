#!/usr/bin/env node
// Traceability check for the RONA documentation suite.
//  - Every SRS-* requirement defined in SRS.md must be cited by at least one TC-* row in Test-Plan-and-QA.md.
//  - Every SRS-* cited by a TC must exist.
//  - Every REQ-* defined in PRD.md must be cited in SRS.md.
// Usage: node scripts/check-trace.ts
import { readFileSync } from "node:fs"

/**
 * Reads a file from docs/.
 * @param f - The file name inside docs/.
 * @returns Its text.
 */
const read = (f: string): string => readFileSync(new URL(`../docs/${f}`, import.meta.url), "utf8")
const prd = read("PRD.md")
const srs = read("SRS.md")
const tp = read("Test-Plan-and-QA.md")

/**
 * Zero-pads a number to three digits.
 * @param n - The number.
 * @returns The padded string.
 */
const pad = (n: number): string => String(n).padStart(3, "0")
/**
 * Every SRS id a text mentions, with ranges like `SRS-ARC-001…004` expanded.
 * @param text - The document text.
 * @returns The set of ids.
 */
function expand(text: string): Set<string> {
  const out = new Set<string>()
  // single IDs
  for (const m of text.matchAll(/SRS-([A-Z0-9]+)-(\d{3})/g)) out.add(`SRS-${m[1]}-${m[2]}`)
  // ranges: SRS-ARC-001…004
  for (const m of text.matchAll(/SRS-([A-Z0-9]+)-(\d{3})\s*…\s*(\d{3})/g)) {
    for (let i = Number(m[2]); i <= Number(m[3]); i++) out.add(`SRS-${m[1]}-${pad(i)}`)
  }
  // lists: SRS-ARC-013/015
  for (const m of text.matchAll(/SRS-([A-Z0-9]+)-(\d{3})((?:\/\d{3})+)/g)) {
    for (const n of m[3].split("/").filter(Boolean)) out.add(`SRS-${m[1]}-${n}`)
  }
  return out
}

// Defined SRS IDs: table rows and "SRS-XXX-nnn:" statements
const defined = new Set<string>()
for (const line of srs.split("\n")) {
  const t = /^\|\s*(SRS-[A-Z0-9]+-\d{3})\b/.exec(line)
  if (t) defined.add(t[1])
  const p = /^(SRS-[A-Z0-9]+-\d{3}):/.exec(line)
  if (p) defined.add(p[1])
}

// TC rows and their SRS citations
const cited = new Map<string, string[]>() // srs -> [tc]
const unknown: string[] = []
for (const line of tp.split("\n")) {
  const m = /^\|\s*(TC-\d{3})\s*\|/.exec(line)
  if (!m) continue
  for (const id of expand(line)) {
    if (!defined.has(id)) unknown.push(`${m[1]} cites unknown ${id}`)
    if (!cited.has(id)) cited.set(id, [])
    cited.get(id)!.push(m[1])
  }
}

const uncovered = [...defined].filter(id => !cited.has(id)).sort((a, b) => (a < b ? -1 : Number(a > b)))

// PRD REQ coverage in SRS
const reqDefined = [...prd.matchAll(/^\|\s*(REQ-[A-Z0-9]+-\d{3})/gm)].map(m => m[1])
const reqCited = new Set([...srs.matchAll(/REQ-[A-Z0-9]+-\d{3}/g)].map(m => m[0]))
const reqMissing = reqDefined.filter(r => !reqCited.has(r))

console.log(`SRS requirements defined: ${defined.size}`)
console.log(`SRS requirements with a test case: ${defined.size - uncovered.length}`)
console.log(`PRD requirements defined: ${reqDefined.length}; not cited in SRS: ${reqMissing.length}`)
if (uncovered.length) console.log("UNCOVERED SRS:", uncovered.join(", "))
if (unknown.length) console.log("UNKNOWN REFERENCES:\n  " + unknown.join("\n  "))
if (reqMissing.length) console.log("PRD REQ NOT IN SRS:", reqMissing.join(", "))

process.exit(uncovered.length || unknown.length || reqMissing.length ? 1 : 0)
