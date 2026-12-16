/**
 * The engine works with no React and no app (ADR-0058).
 *   pnpm exec playwright test --project=headless
 */
import { test, expect } from "@playwright/test"
import { readFileSync } from "node:fs"

/** The five doors, the data model, and the general parts that have no door. */
const ALLOWED = /^@\/core\/((edit|render|export|project|ai)$|(entities|codecs|storage|types)(\/|$))/

test("the harness imports the engine only", () => {
  const source = readFileSync("e2e/headless/harness.ts", "utf8")
  const imports = [...source.matchAll(/(?:\bfrom\s+|\bimport\s*\(?\s*)"([^"]+)"/g)].map(m => m[1])
  expect(imports.length).toBeGreaterThan(0)
  expect(imports.filter(path => !ALLOWED.test(path))).toEqual([])
})

test("open a photo, apply a preset, undo it, export", async ({ page }) => {
  const errors: string[] = []
  const outside: string[] = []
  page.on("pageerror", e => errors.push(e.message))
  page.on("console", m => m.type() === "error" && errors.push(m.text()))
  // Transitive imports too: nothing of the app, and no React, may be loaded.
  page.on("request", r => {
    if (/\/src\/(app|shared|features)\/|[/_]react(-dom)?[._/]/.test(r.url())) outside.push(r.url())
  })

  await page.goto("/e2e/headless/harness.html")
  await page.waitForFunction(() => document.title === "ready")
  const r = await page.evaluate(() => window.headless.run())

  expect(r.opened).toEqual({ width: 600, height: 400, backend: "webgl2" })
  expect(r.presetChanged, "the preset changes the rendered pixels").toBeGreaterThan((600 * 400) / 2)
  expect(r.undoChanged, "undo restores the exact pixels").toBe(0)
  expect(r.exported).toMatchObject({
    count: 1,
    path: "headless.jpg",
    type: "image/jpeg",
    markers: [0xff, 0xd8, 0xff, 0xff, 0xd9],
    width: 600,
    height: 400
  })
  // The file carries the state after the undo, not the preset.
  expect(r.exported.meanFromUndone).toBeLessThan(3)
  expect(r.exported.meanFromPreset).toBeGreaterThan(10)

  expect(outside).toEqual([])
  expect(errors).toEqual([])
})
