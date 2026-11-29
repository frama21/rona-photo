// Source layout guard (SRS-ARC-001, ADR-0020/0021): src/ holds only app, modules, core and shared, and every module
// has an entry: routes.ts (a page) or index.ts (a modal). Dependency rules between them live in .oxlintrc.json + oxlint/ (rona/element-types).
import { existsSync, readdirSync } from "node:fs"

export const TOP_LEVEL = ["app", "modules", "core", "shared"]

/**
 * Layout problems.
 * @param layout - `topLevel`: the directories in src/; `modules`: module name → whether it has an index.ts.
 * @returns One message per problem.
 */
export function layoutProblems({
  topLevel,
  modules
}: {
  topLevel: string[]
  modules: Record<string, boolean>
}): string[] {
  const problems: string[] = []
  for (const d of topLevel)
    if (!TOP_LEVEL.includes(d)) problems.push(`src/${d}: not an allowed top-level directory (ADR-0020)`)
  for (const [name, hasEntry] of Object.entries(modules))
    if (!hasEntry) problems.push(`src/modules/${name}: missing routes.ts (page) or index.ts (modal)`)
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
  const modules = Object.fromEntries(
    dirs("src/modules").map(m => [
      m,
      existsSync(`src/modules/${m}/routes.ts`) || existsSync(`src/modules/${m}/index.ts`)
    ])
  )
  // A folder holding only dotfiles (Finder's .DS_Store) is an OS artefact, not source.
  const topLevel = dirs("src").filter(d => readdirSync(`src/${d}`).some(n => !n.startsWith(".")))
  const bad = layoutProblems({ topLevel, modules })
  console.log(`layout: ${Object.keys(modules).length} modules, ${bad.length} problems`)
  if (bad.length) {
    console.error("FAIL\n  " + bad.join("\n  "))
    process.exit(1)
  }
}
