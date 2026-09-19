// One check per guard: each must fail on a deliberate violation (SRS-ARC-013, -005, NFR-005).
import test from "node:test"
import assert from "node:assert/strict"
import { findViolations, pkgName } from "./check-deps.mjs"
import { newCycles } from "./check-cycles.mjs"
import { overBudget } from "./check-size.mjs"
import { graphProblems, layoutProblems } from "./check-features.mjs"

test("deps: new Radix/TanStack package is flagged, baselined one is not", () => {
  const base = ["@radix-ui/react-dialog"]
  assert.deepEqual(findViolations(["@radix-ui/react-dialog", "react"], base), [])
  assert.deepEqual(findViolations(["@radix-ui/react-menubar", "@tanstack/react-query", "radix-ui"], base), [
    "@radix-ui/react-menubar",
    "@tanstack/react-query",
    "radix-ui"
  ])
})

test("deps: pkgName handles scopes, subpaths and aliases", () => {
  assert.equal(pkgName("@radix-ui/react-slot/dist/x"), "@radix-ui/react-slot")
  assert.equal(pkgName("react/jsx-runtime"), "react")
  assert.equal(pkgName("./local"), null)
  assert.equal(pkgName("@features/catalog"), null)
})

test("cycles: only cycles outside the baseline fail", () => {
  assert.deepEqual(newCycles([["a", "b"]], ["a > b"]), [])
  assert.deepEqual(
    newCycles(
      [
        ["a", "b"],
        ["c", "d"]
      ],
      ["a > b"]
    ),
    ["c > d"]
  )
})

test("size: chunk over budget is reported", () => {
  assert.deepEqual(overBudget({ index: 100 }, { index: 100 }), [])
  assert.equal(overBudget({ index: 101 }, { index: 100 }).length, 1)
})

import { overGate } from "./check-perf.mjs"
test("perf: a metric over its gate is reported", () => {
  const r = {
    coldLoad: { lcpMs: 3000, clsMax: 0 },
    open10kToGridMs: 100,
    gridScroll: { frameP95: 10, maxItemNodes: 36 },
    heapMB: 50
  }
  assert.deepEqual(overGate(r, { lcpMs: 2900, cls: 0.02 }), ["lcpMs: 3000 > 2900"])
  assert.deepEqual(overGate(r, { lcpMs: 3500 }), [])
})

import { findLeaks } from "./check-dist.mjs"
test("dist: a bundle containing dev-only markers is reported", () => {
  const files = [
    { name: "ok.js", text: "console.log('fine')" },
    { name: "leak.js", text: 'const n = "DEMO_0001.jpg"' }
  ]
  assert.deepEqual(findLeaks(files), ["leak.js"])
})

import { sizeViolations, resolved } from "./check-file-size.mjs"
test("file size: new oversized files and growth of baselined ones fail; shrunk ones are reported", () => {
  const baseline = { "a.ts": 500 }
  assert.deepEqual(sizeViolations({ "a.ts": 500, "b.ts": 300 }, baseline), [])
  assert.equal(sizeViolations({ "a.ts": 501 }, baseline).length, 1)
  assert.equal(sizeViolations({ "c.ts": 401 }, baseline).length, 1)
  assert.deepEqual(resolved({ "a.ts": 399 }, baseline), ["a.ts"])
})

test("features: a cyclic graph, a stray top-level dir and a feature without index.ts are flagged", () => {
  assert.equal(graphProblems({ graph: { a: ["b"], b: ["a"] } }).length, 1)
  assert.deepEqual(graphProblems({ graph: { a: ["b"], b: [] }, migrated: ["a"] }), [])
  const graph = { a: [] }
  assert.deepEqual(layoutProblems({ topLevel: ["app", "features"], features: { a: true }, graph }), [])
  assert.equal(layoutProblems({ topLevel: ["app", "widgets"], features: { a: true }, graph }).length, 1)
  assert.equal(layoutProblems({ topLevel: ["app"], features: { a: false }, graph }).length, 1)
  assert.equal(layoutProblems({ topLevel: ["app"], features: { a: true, b: true }, graph }).length, 1)
})
