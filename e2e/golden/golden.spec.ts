/**
 * Golden-image render tests (REQ-TST-001, SRS-ENG-002/003).
 *   pnpm test:golden            compare against references
 *   GOLDEN_UPDATE=1 pnpm test:golden   (re)write references — only ever from a known-good build
 *   GOLDEN_MEASURE=1 pnpm test:golden:measure   measure nondeterminism (writes measurement.json)
 * References are rendered by Chromium on SwiftShader (software GL/Vulkan) so they do not depend on a GPU.
 */
import { test, expect, type Page } from "@playwright/test"
import { mkdirSync, readFileSync, writeFileSync, existsSync } from "node:fs"
import { CASES } from "./cases"
import tolerance from "./tolerance.json" with { type: "json" }

const REF_DIR = "e2e/golden/references"
const BACKENDS = ["webgl2", "webgpu"] as const
type Backend = (typeof BACKENDS)[number]

async function open(page: Page) {
  page.on("pageerror", e => console.warn("[golden pageerror]", e.message))
  page.on("console", m => m.type() === "error" && console.warn("[golden console]", m.text()))
  await page.goto("/e2e/golden/harness.html")
  await page.waitForFunction(() => document.title === "ready")
}

test.describe.configure({ mode: "parallel" })

for (const backend of BACKENDS) {
  test.describe(`golden ${backend}`, () => {
    for (const c of CASES) {
      test(c.id, async ({ page }) => {
        const defect = c.knownDefect?.[backend]
        test.skip(!!defect && !process.env.GOLDEN_MEASURE, `known v1.3.0 defect, no reference blessed: ${defect}`)
        await open(page)
        const out = await page.evaluate(([id, b]) => window.golden.render(id, b as Backend), [c.id, backend])
        test.skip(out.unavailable, `${backend} not available in this browser (got ${out.got})`)
        if (out.unavailable) return

        expect(out.mean, "frame is black — GPU upload or render failed").toBeGreaterThan(8)

        const ref = `${REF_DIR}/${backend}/${c.id}.png`
        if (process.env.GOLDEN_UPDATE) {
          mkdirSync(`${REF_DIR}/${backend}`, { recursive: true })
          writeFileSync(ref, Buffer.from(out.png, "base64"))
          return
        }
        expect(existsSync(ref), `missing reference ${ref} — run with GOLDEN_UPDATE=1`).toBe(true)
        const d = await page.evaluate(
          ([a, b]) => window.golden.diff(a, b),
          [out.png, readFileSync(ref).toString("base64")]
        )
        const tol = tolerance[backend]
        expect(d.sizeMismatch, "output size changed").toBe(false)
        expect(d.maxAbs, `max abs diff (${backend}/${c.id})`).toBeLessThanOrEqual(tol.maxAbs)
        expect(d.meanAbs, `mean abs diff (${backend}/${c.id})`).toBeLessThanOrEqual(tol.meanAbs)
      })
    }
  })
}

test("references exist for every case (no silent gaps)", () => {
  test.skip(!!process.env.GOLDEN_UPDATE)
  for (const c of CASES)
    for (const b of BACKENDS)
      if (!c.knownDefect?.[b] && b === "webgl2")
        expect(existsSync(`${REF_DIR}/${b}/${c.id}.png`), `${b}/${c.id}`).toBe(true)
})

test("PV2 backend parity: WebGL2, WebGPU and the CPU display path agree (ADR-0024)", async ({ page }) => {
  await open(page)
  const gl = await page.evaluate(() => window.golden.render("pv2-lumen-color", "webgl2"))
  const cpu = await page.evaluate(() => window.golden.cpuPv2())
  expect(gl.unavailable).toBe(false)
  if (gl.unavailable) return
  const glCpu = await page.evaluate(([a, b]) => window.golden.diff(a, b), [gl.png, cpu])
  expect(glCpu.meanAbs, "WebGL2 vs CPU mean").toBeLessThanOrEqual(0.5)
  expect(glCpu.maxAbs, "WebGL2 vs CPU max").toBeLessThanOrEqual(4)
  const gpu = await page.evaluate(() => window.golden.render("pv2-lumen-color", "webgpu"))
  if (gpu.unavailable) return
  const glGpu = await page.evaluate(([a, b]) => window.golden.diff(a, b), [gl.png, gpu.png])
  expect(glGpu.meanAbs, "WebGL2 vs WebGPU mean").toBeLessThanOrEqual(0.5)
  expect(glGpu.maxAbs, "WebGL2 vs WebGPU max").toBeLessThanOrEqual(4)
})
