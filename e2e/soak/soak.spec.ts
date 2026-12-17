/**
 * Soak test (SRS-NFR-004, TC-…): open, edit and navigate photos on the PRODUCTION build for SOAK_MINUTES (default 10) and
 * check that the JS heap does not grow without bound. Heap is read after a forced GC every ~10 s; the slope of a
 * linear fit over the samples after the first fifth (warm-up) must stay near zero.
 *   bun run build && bun run test:soak                  # 10 minutes
 *   SOAK_MINUTES=2 bun run test:soak                 # quick check
 * Results go to perf/soak.json.
 */
import { test, expect, type CDPSession } from "@playwright/test"
import { mkdirSync, writeFileSync } from "node:fs"

test.use({ baseURL: `http://localhost:${process.env.E2E_PORT ?? 4174}` })

const MINUTES = Number(process.env.SOAK_MINUTES ?? 10)
const PHOTOS = 40
/** Heap slope after warm-up that counts as "flat": MB per minute. A leak of one 12 MP bitmap per photo is ~50 MB/min. */
const MAX_SLOPE_MB_PER_MIN = 2
const MAX_HEAP_MB = 1024

async function heapMB(cdp: CDPSession): Promise<number> {
  await cdp.send("HeapProfiler.collectGarbage")
  const { metrics } = await cdp.send("Performance.getMetrics")
  return (metrics.find(m => m.name === "JSHeapUsedSize")?.value ?? 0) / 1024 / 1024
}

/** Least-squares slope of y over x. */
function slope(xs: number[], ys: number[]): number {
  const n = xs.length
  const mx = xs.reduce((a, b) => a + b, 0) / n
  const my = ys.reduce((a, b) => a + b, 0) / n
  let num = 0
  let den = 0
  for (let i = 0; i < n; i++) {
    num += (xs[i] - mx) * (ys[i] - my)
    den += (xs[i] - mx) ** 2
  }
  return den === 0 ? 0 : num / den
}

test(`heap stays flat over ${MINUTES} min of open / edit / navigate`, async ({ page, context }) => {
  test.setTimeout((MINUTES + 5) * 60_000)
  const errors: string[] = []
  page.on("pageerror", e => errors.push(e.message))
  const cdp = await context.newCDPSession(page)
  await cdp.send("Performance.enable")

  await page.goto("/")
  await page.getByRole("button", { name: /new project/i }).click()
  await page.getByRole("textbox").first().fill("soak")
  await page.getByRole("button", { name: "Create" }).click()
  await page.waitForSelector('input[type="file"]', { state: "attached" })
  await page.evaluate(async count => {
    const dt = new DataTransfer()
    for (let i = 0; i < count; i++) {
      const c = new OffscreenCanvas(1600, 1067)
      const ctx = c.getContext("2d")!
      const g = ctx.createLinearGradient(0, 0, 1600, 1067)
      g.addColorStop(0, `hsl(${(i * 37) % 360} 60% 40%)`)
      g.addColorStop(1, `hsl(${(i * 37 + 120) % 360} 70% 55%)`)
      ctx.fillStyle = g
      ctx.fillRect(0, 0, 1600, 1067)
      const blob = await c.convertToBlob({ type: "image/jpeg", quality: 0.85 })
      dt.items.add(new File([blob], `soak-${String(i).padStart(3, "0")}.jpg`, { type: "image/jpeg" }))
    }
    const input = document.querySelector('input[type="file"]') as HTMLInputElement
    input.files = dt.files
    input.dispatchEvent(new Event("change", { bubbles: true }))
  }, PHOTOS)
  await page
    .getByRole("button", { name: /^Import( \d+)?/ })
    .last()
    .click()
  await expect(page.getByText(`${PHOTOS} photos`).first()).toBeVisible({ timeout: 180_000 })

  await page.getByRole("gridcell").first().dblclick()
  const exposure = page.getByRole("slider", { name: "Exposure", exact: true })
  await exposure.waitFor({ timeout: 60_000 })

  const samples: Array<{ minute: number; mb: number }> = []
  const start = Date.now()
  let lastSample = 0
  let navigations = 0
  while (Date.now() - start < MINUTES * 60_000) {
    // one round: edit (slider by keys, one history entry), toggle before/after, undo, then the next photo
    await exposure.focus()
    for (let i = 0; i < 6; i++) await page.keyboard.press("ArrowRight")
    await page.keyboard.press("Backslash")
    await page.keyboard.press("Backslash")
    await page.keyboard.press("Control+z")
    await page.locator("body").click({ position: { x: 4, y: 4 } })
    await page.keyboard.press("ArrowRight") // next photo (wraps by going back at the end)
    navigations++
    if (navigations % PHOTOS === 0) for (let i = 0; i < PHOTOS; i++) await page.keyboard.press("ArrowLeft")
    await page.waitForTimeout(150) // NOSONAR: soak pacing between navigations
    if (Date.now() - lastSample >= 10_000) {
      lastSample = Date.now()
      samples.push({ minute: (Date.now() - start) / 60_000, mb: await heapMB(cdp) })
    }
  }
  samples.push({ minute: (Date.now() - start) / 60_000, mb: await heapMB(cdp) })

  const steady = samples.slice(Math.floor(samples.length / 5))
  const perMinute = slope(
    steady.map(s => s.minute),
    steady.map(s => s.mb)
  )
  const peak = Math.max(...samples.map(s => s.mb))
  mkdirSync("perf", { recursive: true })
  writeFileSync(
    "perf/soak.json",
    JSON.stringify(
      {
        date: new Date().toISOString(),
        minutes: MINUTES,
        navigations,
        samples: samples.length,
        slopeMBPerMin: +perMinute.toFixed(3),
        peakMB: +peak.toFixed(1),
        first: samples[0],
        last: samples[samples.length - 1]
      },
      null,
      2
    ) + "\n"
  )
  console.warn(
    `soak: ${navigations} navigations, heap ${samples[0].mb.toFixed(1)} -> ${samples.at(-1)!.mb.toFixed(1)} MB, slope ${perMinute.toFixed(3)} MB/min, peak ${peak.toFixed(1)} MB`
  )

  expect(errors).toEqual([])
  expect(peak).toBeLessThan(MAX_HEAP_MB)
  expect(perMinute).toBeLessThan(MAX_SLOPE_MB_PER_MIN)
})
