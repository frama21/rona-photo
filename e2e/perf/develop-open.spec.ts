import { test, expect, type Page } from "@playwright/test"
import { readdirSync } from "node:fs"
import { join } from "node:path"

test.use({ baseURL: `http://localhost:${process.env.E2E_PORT ?? 4174}` }) // production build

/**
 * Opening a RAW in Develop (ADR-0029): click → the "Loading image…" note gone (the photo can be edited) for a cold
 * open, a warm open (linear source cached, after a reload) and switching to the next photo, at CPU ×1 and ×4. Point
 * RONA_PERF_RAW_DIR at a folder of RAWs (the first three are used). Numbers land in the annotations and the console.
 */
const DIR = process.env.RONA_PERF_RAW_DIR

type W = { __lt: { s: number; d: number }[] }

/**
 * Sets the CPU slowdown of the page through CDP.
 * @param page - The page.
 * @param rate - 1 = none, 4 = the low-end profile.
 */
async function throttle(page: Page, rate: number): Promise<void> {
  const cdp = await page.context().newCDPSession(page)
  await cdp.send("Emulation.setCPUThrottlingRate", { rate })
}

/**
 * Times how long the "Loading image…" note is on screen after `action`, and the main-thread long tasks meanwhile.
 * @param page - The page.
 * @param action - Starts the open (a double click, a key).
 * @returns Milliseconds until the note is gone, and the long tasks (ms each).
 */
async function timeOpen(page: Page, action: () => Promise<void>): Promise<{ ms: number; lt: number[] }> {
  const t0 = await page.evaluate(() => performance.now())
  await action()
  await page.getByRole("application", { name: "Image viewer" }).waitFor({ timeout: 60_000 })
  await expect(page.getByText("Loading image…")).toHaveCount(0, { timeout: 120_000 })
  const t1 = await page.evaluate(() => performance.now())
  const lt = await page.evaluate(t => (window as never as W).__lt.filter(x => x.s >= t).map(x => x.d), t0)
  return { ms: Math.round(t1 - t0), lt }
}

for (const [profile, rate] of [
  ["desktop", 1],
  ["low-end", 4]
] as const) {
  test(`Develop open timeline (${profile})`, async ({ page }) => {
    test.skip(!DIR, "set RONA_PERF_RAW_DIR to a folder of RAW files")
    test.setTimeout(600_000)
    const files = readdirSync(DIR!)
      .filter(f => /\.(cr2|cr3|nef|arw|dng|rw2|raf|orf)$/i.test(f))
      .sort()
      .slice(0, 3)
      .map(f => join(DIR!, f))
    expect(files.length).toBeGreaterThan(1)

    await page.addInitScript(() => {
      const w = window as never as W
      w.__lt = []
      new PerformanceObserver(l =>
        l.getEntries().forEach(e => w.__lt.push({ s: e.startTime, d: Math.round(e.duration) }))
      ).observe({ type: "longtask" })
    })
    await page.goto("/")
    await page.getByRole("button", { name: /new project/i }).click()
    await page.getByRole("textbox").first().fill(`open-${profile}`)
    await page.getByRole("button", { name: "Create" }).click()
    await page.waitForSelector('input[type="file"]', { state: "attached" })
    await page.locator('input[type="file"]').setInputFiles(files)
    await page
      .getByRole("button", { name: /^Import( \d+)?/ })
      .last()
      .click()
    await expect(page.getByText(new RegExp(`^${files.length} photos?$`))).toBeVisible({ timeout: 120_000 })
    await expect(page.getByText(/Importing/)).toHaveCount(0, { timeout: 120_000 })
    await throttle(page, rate)

    // Cold: nothing cached (an import decodes no RAW, ADR-0033): the camera JPEG first, the RAW decoded on open.
    const cells = page.getByRole("gridcell")
    const cold = await timeOpen(page, () => cells.first().dblclick())

    // Switching to the next photo (the filmstrip / arrow keys).
    await page.waitForTimeout(3000) // NOSONAR: let the open photo settle (a neighbour is read ahead only if cached)
    const next = await timeOpen(page, () => page.keyboard.press("ArrowRight"))

    // Warm from disk: reload so nothing is in memory, and the linear cache written by the first open is used.
    await page.goto(page.url().replace(/\/develop\/.*$/, "/library"))
    await page.getByRole("gridcell").first().waitFor({ timeout: 60_000 })
    await throttle(page, rate)
    const warm = await timeOpen(page, () => page.getByRole("gridcell").last().dblclick())

    const fmt = (r: { ms: number; lt: number[] }) =>
      `${r.ms}ms; long-tasks count=${r.lt.length} max=${Math.max(0, ...r.lt)}ms`
    const a = test.info().annotations
    a.push({ type: "cold-open", description: fmt(cold) })
    a.push({ type: "switch-next", description: fmt(next) })
    a.push({ type: "warm-open", description: fmt(warm) })
    console.warn(`OPEN-PERF ${profile} ` + JSON.stringify(Object.fromEntries(a.map(x => [x.type, x.description]))))
    await expect(page.getByText(/could not be decoded|not supported/i)).toHaveCount(0)
  })
}
