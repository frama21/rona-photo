/** Measures render nondeterminism (run-to-run) and WebGPU-vs-WebGL2 drift to set tolerance from data (SRS-ENG-003). */
import { test, expect } from "@playwright/test"
import { existsSync, writeFileSync } from "node:fs"
import { CASES } from "./cases"

const RUNS = 4

test("measure golden nondeterminism", async ({ browser }) => {
  test.skip(!process.env.GOLDEN_MEASURE, "measurement run only (GOLDEN_MEASURE=1)") // NOSONAR: conditional skip with its reason
  test.setTimeout(600_000)
  const result: Record<string, Record<string, unknown>> = { webgl2: {}, webgpu: {}, crossBackend: {} }
  const shots: Record<string, Record<string, string[]>> = { webgl2: {}, webgpu: {} }

  for (const backend of ["webgl2", "webgpu"] as const) {
    for (const c of CASES) {
      const runs: string[] = []
      for (let i = 0; i < RUNS; i++) {
        const page = await browser.newPage()
        await page.goto("/e2e/golden/harness.html")
        await page.waitForFunction(() => document.title === "ready")
        const out = await page.evaluate(
          ([id, b]) => window.golden.render(id, b as "webgl2" | "webgpu"),
          [c.id, backend]
        )
        await page.close()
        if (out.unavailable) break
        runs.push(out.png)
      }
      shots[backend][c.id] = runs
      if (!runs.length) {
        result[backend][c.id] = "unavailable"
        continue
      }
      const page = await browser.newPage()
      await page.goto("/e2e/golden/harness.html")
      await page.waitForFunction(() => document.title === "ready")
      let maxAbs = 0,
        meanAbs = 0
      for (let i = 1; i < runs.length; i++) {
        const d = await page.evaluate(([a, b]) => window.golden.diff(a, b), [runs[0], runs[i]])
        maxAbs = Math.max(maxAbs, d.maxAbs)
        meanAbs = Math.max(meanAbs, d.meanAbs)
      }
      await page.close()
      result[backend][c.id] = { maxAbs, meanAbs }
    }
  }
  const page = await browser.newPage()
  await page.goto("/e2e/golden/harness.html")
  await page.waitForFunction(() => document.title === "ready")
  for (const c of CASES) {
    const a = shots.webgl2[c.id]?.[0],
      b = shots.webgpu[c.id]?.[0]
    if (a && b) {
      const d = await page.evaluate(([x, y]) => window.golden.diff(x, y), [a, b])
      result.crossBackend[c.id] = { maxAbs: d.maxAbs, meanAbs: d.meanAbs, over2: d.over2 }
    }
  }
  writeFileSync("e2e/golden/measurement.json", JSON.stringify(result, null, 2) + "\n")
  expect(existsSync("e2e/golden/measurement.json")).toBe(true)
})
