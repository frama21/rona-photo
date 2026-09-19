// Feature dependency graph guard (SRS-ARC-003, ADR-0001): features.graph.json must be a DAG whose
// nodes and edges are all declared, and every migrated feature must be a node.
import { readFileSync } from "node:fs"

/** Problems in a graph file: undeclared targets, migrated-but-unknown features, cycles (as "a > b > a"). */
export function graphProblems({ graph, migrated = [] }) {
  const problems = []
  for (const [from, tos] of Object.entries(graph))
    for (const to of tos) if (!(to in graph)) problems.push(`${from} -> ${to}: target is not a declared feature`)
  for (const m of migrated) if (!(m in graph)) problems.push(`migrated feature "${m}" is not in the graph`)
  const state = {}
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

if (import.meta.url === `file://${process.argv[1]}`) {
  const g = JSON.parse(readFileSync("features.graph.json", "utf8"))
  const bad = graphProblems(g)
  console.log(
    `feature graph: ${Object.keys(g.graph).length} features, ${g.migrated.length} migrated, ${bad.length} problems`
  )
  if (bad.length) {
    console.error("FAIL\n  " + bad.join("\n  "))
    process.exit(1)
  }
}
