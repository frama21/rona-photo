// Source layout guard (SRS-ARC-001, ADR-0020/0021): src/ holds only app, features, core and shared, and every feature
// has an entry: routes.ts (a page) or index.ts (a modal). Dependency rules between them live in .oxlintrc.json + oxlint/ (rona/element-types).
import { existsSync, readdirSync } from "node:fs"

export const TOP_LEVEL = ["app", "features", "core", "shared", "test"]

/** Where a test of a core module may live. */
const CORE_TEST = /^src\/core\/(?!tests\/)[^/]+\/tests\/(unit-test|integration-test|e2e-test)\//

/**
 * Layout problems.
 * @param layout - `topLevel`: the directories in src/; `features`: feature name → whether it has an index.ts;
 * `coreTests`: the test files under src/core.
 * @returns One message per problem.
 */
export function layoutProblems({
  topLevel,
  features,
  coreTests = []
}: {
  topLevel: string[]
  features: Record<string, boolean>
  coreTests?: string[]
}): string[] {
  const problems: string[] = []
  for (const d of topLevel)
    if (!TOP_LEVEL.includes(d)) problems.push(`src/${d}: not an allowed top-level directory (ADR-0020)`)
  for (const [name, hasEntry] of Object.entries(features))
    if (!hasEntry) problems.push(`src/features/${name}: missing routes.ts (page) or index.ts (modal)`)
  for (const f of coreTests)
    if (!CORE_TEST.test(f))
      problems.push(`${f}: a core test lives in src/core/<module>/tests/{unit-test,integration-test,e2e-test}/`)
  return problems
}

if (import.meta.url === `file://${process.argv[1]}`) {
  /**
   * Names of the subdirectories of a directory.
   * @param p - The directory path.
   * @returns The directory names.
   */
  const dirs = (p: string): string[] =>
    readdirSync(p, { withFileTypes: true })
      .filter(e => e.isDirectory())
      .map(e => e.name)
  const features = Object.fromEntries(
    dirs("src/features").map(m => [
      m,
      existsSync(`src/features/${m}/routes.ts`) || existsSync(`src/features/${m}/index.ts`)
    ])
  )
  // A folder holding only dotfiles (Finder's .DS_Store) is an OS artefact, not source.
  const topLevel = dirs("src").filter(d => readdirSync(`src/${d}`).some(n => !n.startsWith(".")))
  const coreTests = readdirSync("src/core", { recursive: true, encoding: "utf8" })
    .filter(f => /\.(test|spec)\.tsx?$/.test(f))
    .map(f => `src/core/${f.replaceAll("\\", "/")}`)
  const bad = layoutProblems({ topLevel, features, coreTests })
  console.log(`layout: ${Object.keys(features).length} features, ${bad.length} problems`)
  if (bad.length) {
    console.error("FAIL\n  " + bad.join("\n  "))
    process.exit(1)
  }
}
