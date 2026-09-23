#!/usr/bin/env node
// Traceability check for the LUMEN documentation suite.
//  - Every SRS-* requirement defined in SRS.md must be cited by at least one TC-* row in Test-Plan-and-QA.md.
//  - Every SRS-* cited by a TC must exist.
//  - Every REQ-* defined in PRD.md must be cited in SRS.md.
// Usage: node scripts/check-trace.mjs [--matrix]   (run from the docs/ folder)
// PRD.md/SRS.md/Test-Plan-and-QA.md are the live docs at docs/ root (P4.4 promoted them out of
// docs/revamp/); this script stays in docs/revamp/scripts/ alongside the process archive it also
// writes to (traceability-matrix.md), so it reaches up two levels for the live docs, one for that.
import { readFileSync, writeFileSync } from "node:fs"

const read = f => readFileSync(new URL(`../../${f}`, import.meta.url), "utf8")
const prd = read("PRD.md")
const srs = read("SRS.md")
const tp = read("Test-Plan-and-QA.md")

const pad = n => String(n).padStart(3, "0")
function expand(text) {
  const out = new Set()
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
const defined = new Set()
for (const line of srs.split("\n")) {
  const t = line.match(/^\|\s*(SRS-[A-Z0-9]+-\d{3})\b/)
  if (t) defined.add(t[1])
  const p = line.match(/^(SRS-[A-Z0-9]+-\d{3}):/)
  if (p) defined.add(p[1])
}

// TC rows and their SRS citations
const cited = new Map() // srs -> [tc]
const unknown = []
for (const line of tp.split("\n")) {
  const m = line.match(/^\|\s*(TC-\d{3})\s*\|/)
  if (!m) continue
  for (const id of expand(line)) {
    if (!defined.has(id)) unknown.push(`${m[1]} cites unknown ${id}`)
    if (!cited.has(id)) cited.set(id, [])
    cited.get(id).push(m[1])
  }
}

const uncovered = [...defined].filter(id => !cited.has(id)).sort()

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

if (process.argv.includes("--matrix")) {
  const rows = ["# Requirement → test matrix (generated)", "", "| SRS | Test cases |", "| --- | ---------- |"]
  for (const id of [...defined].sort()) rows.push(`| ${id} | ${(cited.get(id) || ["—"]).join(", ")} |`)
  writeFileSync(new URL("../traceability-matrix.md", import.meta.url), rows.join("\n") + "\n")
  console.log("Wrote traceability-matrix.md")
}
process.exit(uncovered.length || unknown.length || reqMissing.length ? 1 : 0)
