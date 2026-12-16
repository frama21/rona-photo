/**
 * Golden-image render tests (REQ-TST-001, SRS-ENG-002/003).
 *   bun run test:golden            compare against references
 *   GOLDEN_UPDATE=1 bun run test:golden   (re)write references — only ever from a known-good build
 *   GOLDEN_MEASURE=1 bun run test:golden:measure   measure nondeterminism (writes measurement.json)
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
        test.skip(!!defect && !process.env.GOLDEN_MEASURE, `known v1.3.0 defect, no reference blessed: ${defect}`) // NOSONAR: conditional skip with its reason
        await open(page)
        const out = await page.evaluate(([id, b]) => window.golden.render(id, b as Backend), [c.id, backend])
        test.skip(out.unavailable, `${backend} not available in this browser (got ${out.got})`) // NOSONAR: conditional skip with its reason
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

/**
 * Tiled export parity (ADR-0026): every case rendered through the tiled pipeline with small, deliberately odd tile
 * sizes must match its whole-frame render within ΔE2000 max < 1.0 (beyond single-LSB rounding) and mean < 0.3.
 */
const TILES = [64, 257] as const
for (const backend of BACKENDS) {
  test.describe(`tiled ${backend}`, () => {
    for (const c of CASES) {
      for (const tile of TILES) {
        test(`${c.id} @${tile}`, async ({ page }) => {
          test.skip(!!c.knownDefect?.[backend], `known defect: ${c.knownDefect?.[backend]}`) // NOSONAR: conditional skip with its reason
          test.skip(!!process.env.GOLDEN_UPDATE, "parity check, nothing to update") // NOSONAR: conditional skip with its reason
          await open(page)
          const full = await page.evaluate(([id, b]) => window.golden.render(id, b as Backend), [c.id, backend])
          test.skip(full.unavailable, `${backend} not available`) // NOSONAR: conditional skip with its reason
          if (full.unavailable) return
          const tiled = await page.evaluate(
            ([id, b, t]) => window.golden.renderTiled(id as string, b as Backend, t as number),
            [c.id, backend, tile] as const
          )
          if (tiled.unavailable) return
          const d = await page.evaluate(([a, b]) => window.golden.deltaE(a, b), [full.png, tiled.png])
          console.warn(
            `[tiled] ${backend} ${c.id} @${tile}: ΔE max ${d.max.toFixed(3)} mean ${d.mean.toFixed(4)} beyond-1LSB ${d.maxBeyondLsb.toFixed(3)} maxAbs ${d.maxAbs} worst ${JSON.stringify(d.worst)}`
          )
          expect(d.sizeMismatch, "tiled output size differs").toBe(false)
          // ΔE2000 max < 1.0 over every pixel that differs by more than one 8-bit step; lone ±1 LSB rounding flips
          // (ΔE up to ~1.25 in dark greys) are quantisation, bounded separately by maxAbs.
          expect(d.maxBeyondLsb, `ΔE2000 max beyond 1 LSB (${backend}/${c.id}@${tile})`).toBeLessThan(1.0)
          expect(d.maxAbs, `max channel difference (${backend}/${c.id}@${tile})`).toBeLessThanOrEqual(2)
          expect(d.mean, `ΔE2000 mean (${backend}/${c.id}@${tile})`).toBeLessThan(0.3)
        })
      }
    }
  })
}

/**
 * Streaming JPEG vs the canvas encoder it replaces (ADR-0026): same quality scale → comparable size and fidelity.
 */
for (const q of [60, 85, 95]) {
  test(`streaming JPEG matches the canvas encoder at quality ${q}`, async ({ page }) => {
    await open(page)
    const r = await page.evaluate(quality => window.golden.jpegCalibration(quality), q)
    console.warn(
      `[jpeg q${q}] ours ${r.oursBytes} B mean ${r.ours.mean.toFixed(2)} · canvas ${r.canvasBytes} B mean ${r.canvas.mean.toFixed(2)}`
    )
    expect([r.ours.width, r.ours.height]).toEqual([r.canvas.width, r.canvas.height])
    expect(r.oursBytes / r.canvasBytes).toBeGreaterThan(0.8)
    expect(r.oursBytes / r.canvasBytes).toBeLessThan(1.25)
    expect(r.ours.mean).toBeLessThanOrEqual(r.canvas.mean * 1.15 + 0.1)
  })
}

test("references exist for every case (no silent gaps)", () => {
  test.skip(!!process.env.GOLDEN_UPDATE, "references are being regenerated") // NOSONAR: conditional skip with its reason
  for (const c of CASES)
    for (const b of BACKENDS)
      if (!c.knownDefect?.[b] && b === "webgl2")
        expect(existsSync(`${REF_DIR}/${b}/${c.id}.png`), `${b}/${c.id}`).toBe(true)
})

test("PV2 backend parity: WebGL2, WebGPU and the CPU display path agree (ADR-0024)", async ({ page }) => {
  await open(page)
  const gl = await page.evaluate(() => window.golden.render("pv2-rona-color", "webgl2"))
  const cpu = await page.evaluate(() => window.golden.cpuPv2())
  expect(gl.unavailable).toBe(false)
  if (gl.unavailable) return
  const glCpu = await page.evaluate(([a, b]) => window.golden.diff(a, b), [gl.png, cpu])
  expect(glCpu.meanAbs, "WebGL2 vs CPU mean").toBeLessThanOrEqual(0.5)
  expect(glCpu.maxAbs, "WebGL2 vs CPU max").toBeLessThanOrEqual(4)
  const gpu = await page.evaluate(() => window.golden.render("pv2-rona-color", "webgpu"))
  if (gpu.unavailable) return
  const glGpu = await page.evaluate(([a, b]) => window.golden.diff(a, b), [gl.png, gpu.png])
  expect(glGpu.meanAbs, "WebGL2 vs WebGPU mean").toBeLessThanOrEqual(0.5)
  expect(glGpu.maxAbs, "WebGL2 vs WebGPU max").toBeLessThanOrEqual(4)
})
