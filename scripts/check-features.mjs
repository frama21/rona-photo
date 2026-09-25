// Feature dependency graph guard (SRS-ARC-003, ADR-0001): features.graph.json must be a DAG whose
// nodes and edges are all declared, and every migrated feature must be a node.
import { existsSync, readdirSync, readFileSync } from "node:fs"

/**
 * Problems in a graph file: undeclared targets, migrated-but-unknown features, cycles (as "a > b > a").
 * @returns One message per problem.
 */
export function graphProblems({ graph, migrated = [] }) {
  const problems = []
  for (const [from, tos] of Object.entries(graph))
    for (const to of tos) if (!(to in graph)) problems.push(`${from} -> ${to}: target is not a declared feature`)
  for (const m of migrated) if (!(m in graph)) problems.push(`migrated feature "${m}" is not in the graph`)
  const state = {}
  /**
   * Depth-first walk that records the first cycle through each node.
   * @param n - The feature to visit.
   * @param path - Features on the current walk.
   * @returns The new problem count when a cycle is found, otherwise nothing.
   */
  const visit = (n, path) => {
    if (state[n] === 2) return
    if (state[n] === 1) return problems.push(`cycle: ${[...path.slice(path.indexOf(n)), n].join(" > ")}`)
    state[n] = 1
    for (const t of graph[n] ?? []) visit(t, [...path, n])
    state[n] = 2
  }
  for (const n of Object.keys(graph)) visit(n, [])
  return problems
}

/**
 * Source layout (SRS-ARC-001, TC-004): the only top-level dirs are the four layers (plus `test` support code); every
 *  feature has an `index.ts`, and every directory under `features/` is a node of the graph.
 * @returns One message per problem.
 */
export function layoutProblems({ topLevel, features, graph }) {
  const problems = []
  const allowed = new Set(["app", "features", "shared", "core", "modules", "test"])
  for (const d of topLevel)
    if (!allowed.has(d)) problems.push(`src/${d}: not an allowed top-level directory (SRS-ARC-001)`)
  for (const [name, hasIndex] of Object.entries(features)) {
    if (!(name in graph)) problems.push(`src/features/${name}: not declared in features.graph.json`)
    if (!hasIndex) problems.push(`src/features/${name}: missing index.ts (public API)`)
  }
  for (const name of Object.keys(graph))
    if (!(name in features)) problems.push(`features.graph.json: "${name}" has no directory in src/features`)
  return problems
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const g = JSON.parse(readFileSync("features.graph.json", "utf8"))
  /**
   * Names of the subdirectories of a directory.
   * @param p - The directory path.
   * @returns The directory names.
   */
  const dirs = p =>
    readdirSync(p, { withFileTypes: true })
      .filter(e => e.isDirectory())
      .map(e => e.name)
  // src/features empties out during the restructure (ADR-0020); modules must each expose an index.ts entry.
  /**
   * Subdirectories of a directory that may not exist.
   * @param p - The directory path.
   * @returns The directory names (none when it is missing).
   */
  const listed = p => (existsSync(p) ? dirs(p) : [])
  const features = Object.fromEntries(
    listed("src/features").map(f => [f, existsSync(`src/features/${f}/index.ts`)])
  )
  const modules = listed("src/modules")
    .filter(m => !existsSync(`src/modules/${m}/index.ts`))
    .map(m => `src/modules/${m}: missing index.ts (route or modal entry)`)
  const bad = [
    ...graphProblems(g),
    ...layoutProblems({ topLevel: dirs("src"), features, graph: g.graph }),
    ...modules
  ]
  console.log(
    `feature graph: ${Object.keys(g.graph).length} features, ${g.migrated.length} migrated, ${bad.length} problems`
  )
  if (bad.length) {
    console.error("FAIL\n  " + bad.join("\n  "))
    process.exit(1)
  }
}
