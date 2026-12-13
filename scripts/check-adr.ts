#!/usr/bin/env node
// ADR/doc ownership guard (SRS-ARC-018, TC-015): a change touching a structural path should carry
// an ADR or a doc update in the same diff — inspection tooling, not a hard CI gate (the SRS type is
// "I", not "T"): a reviewer or contributor runs `pnpm check:adr [baseRef]` before opening/merging a
// PR that touches architecture, and decides whether a waiver is warranted.
import { execFileSync } from "node:child_process"

/** A path counts as "structural" if it changes the shape of the codebase, not just its content. */
export const STRUCTURAL_PATTERNS = [
  /^\.oxlintrc\.json$/,
  /^oxlint\//,
  /^tsconfig.*\.json$/,
  /^vite\.config\.ts$/,
  /^playwright\.config\.ts$/,
  /^src\/core\//,
  /^src\/shared\/entities\//,
  /^src\/app\/stores\//,
  /^package\.json$/,
  /^pnpm-lock\.yaml$/
]

/** A path that counts as the "docs were touched" half of the pair. */
const DOC_PATTERNS = [/^docs\//, /^README\.md$/]

/**
 * Given the changed file list for one diff, decides whether it needs an ADR/doc change.
 * Returns `[]` when clean, or one string explaining what's missing.
 * @param changedFiles - Paths changed in the diff.
 * @returns An empty array, or one message explaining what is missing.
 */
export function adrProblems(changedFiles: string[]): string[] {
  const structural = changedFiles.filter((f: string) => STRUCTURAL_PATTERNS.some(p => p.test(f)))
  if (structural.length === 0) return []
  const hasDocChange = changedFiles.some((f: string) => DOC_PATTERNS.some(p => p.test(f)))
  if (hasDocChange) return []
  return [
    `Structural path(s) changed with no docs/ or README.md change in the same diff: ${structural.join(", ")}. ` +
      `Record an ADR in the decision log and update the relevant doc, or note why this one doesn't need one.`
  ]
}

/**
 * Files changed on this branch since it forked from `baseRef`.
 * @param baseRef - The branch or commit to diff against.
 * @returns The changed paths.
 */
function changedFilesAgainst(baseRef: string): string[] {
  const merged = execFileSync("git", ["merge-base", baseRef, "HEAD"], { encoding: "utf8" }).trim() // NOSONAR: dev/CI script, git resolved from PATH
  return execFileSync("git", ["diff", "--name-only", `${merged}..HEAD`], { encoding: "utf8" }) // NOSONAR: dev/CI script, git resolved from PATH
    .split("\n")
    .filter(Boolean)
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const baseRef = process.argv[2] ?? "main"
  let files: string[]
  try {
    files = changedFilesAgainst(baseRef)
  } catch (err) {
    console.error(`Could not diff against "${baseRef}": ${err instanceof Error ? err.message : String(err)}`)
    process.exit(2)
  }
  const problems = adrProblems(files)
  if (problems.length > 0) {
    console.log(problems.join("\n"))
    process.exitCode = 1
  } else {
    console.log(`No structural changes against ${baseRef} without a matching docs change.`)
  }
}
