import { test, expect, type Page } from "@playwright/test"
import { fileURLToPath } from "node:url"

test.use({ baseURL: `http://localhost:${process.env.E2E_PORT ?? 4174}` }) // production build

const RAW = fileURLToPath(new URL("../fixtures/raw/lx7.rw2", import.meta.url))

/** Bound on any single main-thread long task, ms. Software-GL harness; see ADR-0018 addendum for the measured numbers. */
const MAX_LONG_TASK_MS = 1200

type W = { __lt: { d: number }[]; __bmp: string[] }
const drain = (page: Page) =>
  page.evaluate(() => {
    const w = window as never as W
    const d = w.__lt.map(t => t.d)
    w.__lt.length = 0
    return d
  })

/**
 * SRS-ENG-010 / TC-104 for RAW: LibRaw runs in libraw-wasm's own worker, so the main thread only sees transfer and the
 * per-pixel copy (`toImageData`) plus bitmap creation. Measures import (embedded-preview fast path) and Develop open
 * (full demosaic), and reports JS vs native time from the CDP sampling profiler.
 */
test("RAW import and Develop open: main-thread long tasks stay bounded", async ({ page }) => {
  test.setTimeout(180_000)
  await page.addInitScript(() => {
    const w = window as never as W
    w.__lt = []
    w.__bmp = []
    new PerformanceObserver(l => l.getEntries().forEach(e => w.__lt.push({ d: Math.round(e.duration) }))).observe({
      type: "longtask"
    })
    const orig = window.createImageBitmap.bind(window)
    window.createImageBitmap = (async (src: ImageBitmapSource, ...a: unknown[]) => {
      const r = await (orig as (...x: unknown[]) => Promise<ImageBitmap>)(src, ...a)
      w.__bmp.push(`${src.constructor.name}${src instanceof Blob ? ":" + src.type : ""} -> ${r.width}x${r.height}`)
      return r
    }) as typeof window.createImageBitmap
  })
  await page.goto("/")
  await page.getByRole("button", { name: /new project/i }).click()
  await page.getByRole("textbox").first().fill("raw-lt")
  await page.getByRole("button", { name: "Create" }).click()
  await page.waitForSelector('input[type="file"]', { state: "attached" })

  const cdp = await page.context().newCDPSession(page)
  await cdp.send("Profiler.enable")
  const profile = async (label: string, run: () => Promise<void>) => {
    await cdp.send("Profiler.start")
    await run()
    const { profile } = await cdp.send("Profiler.stop")
    const self = new Map<number, number>()
    profile.timeDeltas.forEach((dt, i) => self.set(profile.samples[i], (self.get(profile.samples[i]) ?? 0) + dt))
    let js = 0
    let native = 0
    for (const n of profile.nodes) {
      const ms = (self.get(n.id) ?? 0) / 1000
      const f = n.callFrame.functionName
      if (f === "(idle)") continue
      if (f.startsWith("(") || !n.callFrame.url) native += ms
      else js += ms
    }
    test.info().annotations.push({
      type: `${label}-profile-ms`,
      description: `js=${js.toFixed(0)} native=${native.toFixed(0)}`
    })
  }

  await profile("import", async () => {
    await page.locator('input[type="file"]').setInputFiles(RAW)
    await page
      .getByRole("button", { name: /^Import( \d+)?/ })
      .last()
      .click()
    await page.getByRole("gridcell", { name: /lx7\.rw2/i }).waitFor({ timeout: 60_000 })
    await page.waitForTimeout(1500) // NOSONAR: let thumbnails settle
  })
  const imp = await drain(page)
  await expect(page.getByRole("gridcell").first()).toBeVisible()

  await profile("develop", async () => {
    await page.getByRole("gridcell").first().dblclick()
    await page.getByRole("application", { name: "Image viewer" }).waitFor({ timeout: 60_000 })
    await page.waitForTimeout(3000) // NOSONAR: full demosaic follows the preview
  })
  const dev = await drain(page)
  await expect(page.getByText(/could not be decoded|not supported/i)).toHaveCount(0)
  const bmp = await page.evaluate(() => (window as never as W).__bmp)

  const a = test.info().annotations
  a.push({ type: "import-long-tasks-ms", description: `${imp.length}: ${imp.join(", ")}` })
  a.push({ type: "develop-long-tasks-ms", description: `${dev.length}: ${dev.join(", ")}` })
  a.push({ type: "createImageBitmap", description: bmp.join(" | ") })
  expect(Math.max(0, ...imp, ...dev)).toBeLessThan(MAX_LONG_TASK_MS)
})
