// Import-cycle guard (SRS-ARC-005). Type-only imports are ignored; a lazy `import()` counts, like any other.
// Parsed with Vite's own parser, in-process: no TypeScript compiler process for a list of import specifiers.
// ponytail: ratchet — cycles already in guards-baseline.json are tolerated until P1 fixes them.
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs"
import { dirname, join, relative } from "node:path"
import { parseSync } from "vite"

/**
 * Orders two strings by UTF-16 code units, like the default `sort()`: stable across locales and runtimes.
 * @param a - First string.
 * @param b - Second string.
 * @returns Negative, zero or positive.
 */
const byCode = (a: string, b: string): number => Number(a > b) - Number(a < b)

/**
 * Cycles (as "a > b" strings) that are not in the baseline.
 * @param cycles - Import cycles found in the sources.
 * @param baseline - Known cycles, as strings.
 * @returns The new cycles.
 */
export function newCycles(cycles: string[][], baseline: string[]): string[] {
  return cycles.map(c => c.join(" > ")).filter(c => !baseline.includes(c))
}

/**
 * The modules a source file loads at run time.
 * @param file - Its name (the extension picks the syntax).
 * @param code - Its text.
 * @returns The specifiers of value imports, re-exports and `import()` calls.
 */
export function importsOf(file: string, code: string): string[] {
  const { staticImports, staticExports, dynamicImports } = parseSync(file, code).module
  return [
    // `import "x"` has no entries: it is loaded for what it does.
    ...staticImports
      .filter(i => !i.entries.length || i.entries.some(e => !e.isType))
      .map(i => i.moduleRequest.value),
    ...staticExports
      .flatMap(e => e.entries)
      .flatMap(e => (e.moduleRequest && !e.isType ? [e.moduleRequest.value] : [])),
    // The span is the argument as written: only a plain string names a module.
    ...dynamicImports.flatMap(d => {
      const written = /^["'`]([^"'`$]+)["'`]$/.exec(code.slice(d.moduleRequest.start, d.moduleRequest.end))
      return written ? [written[1]] : []
    })
  ]
}

/**
 * The cycles of an import graph, found depth first.
 * @param graph - Module to the modules it imports.
 * @returns Each cycle once, as its modules in import order.
 */
export function findCycles(graph: Record<string, string[]>): string[][] {
  const done = new Set<string>()
  const path: string[] = []
  const found = new Map<string, string[]>()
  /**
   * Follows a module's imports, remembering the way there.
   * @param node - The module.
   */
  const visit = (node: string): void => {
    const at = path.indexOf(node)
    if (at >= 0) {
      const cycle = path.slice(at)
      const first = cycle.indexOf(cycle.toSorted(byCode)[0])
      const ordered = [...cycle.slice(first), ...cycle.slice(0, first)]
      found.set(ordered.join(" > "), ordered)
      return
    }
    if (done.has(node)) return
    path.push(node)
    for (const next of graph[node] ?? []) visit(next)
    path.pop()
    done.add(node)
  }
  for (const node of Object.keys(graph).sort(byCode)) visit(node)
  return [...found.values()]
}

/**
 * The import graph of the TypeScript files under a folder, with `@/` read as that folder.
 * @param root - The source folder.
 * @returns Module (relative to the folder) to the modules it imports.
 */
function graphOf(root: string): Record<string, string[]> {
  const files = (readdirSync(root, { recursive: true }) as string[]).filter(f => /\.tsx?$/.test(f))
  /**
   * The source file a specifier means.
   * @param from - The importing module.
   * @param specifier - What it wrote.
   * @returns The module, or null for a package or a file that is not TypeScript.
   */
  const resolve = (from: string, specifier: string): string | null => {
    const [path] = specifier.split("?")
    const base = path.startsWith("@/") ? join(root, path.slice(2)) : join(root, dirname(from), path)
    if (!path.startsWith("@/") && !path.startsWith(".")) return null // a package
    const hit = [base, `${base}.ts`, `${base}.tsx`, join(base, "index.ts"), join(base, "index.tsx")].find(
      c => /\.tsx?$/.test(c) && existsSync(c) && statSync(c).isFile()
    )
    return hit ? relative(root, hit) : null
  }
  return Object.fromEntries(
    files.map(f => [f, importsOf(f, readFileSync(join(root, f), "utf8")).flatMap(s => resolve(f, s) ?? [])])
  )
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const baseline = JSON.parse(readFileSync("scripts/guards-baseline.json", "utf8")).cycles
  const cycles = findCycles(graphOf("src"))
  const bad = newCycles(cycles, baseline)
  console.log(`import cycles: ${cycles.length} total, ${cycles.length - bad.length} baselined, ${bad.length} new`)
  if (bad.length) {
    console.error("FAIL new import cycles:\n  " + bad.join("\n  "))
    process.exit(1)
  }
}
