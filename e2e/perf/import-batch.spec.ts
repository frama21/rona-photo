import { test, expect, type Page } from "@playwright/test"
import { readdirSync } from "node:fs"
import { join } from "node:path"

test.use({ baseURL: "http://localhost:4173" }) // production build

/**
 * Import of a batch of RAWs (ADR-0028): time to the first photo in the Library, total time and main-thread long tasks,
 * at CPU x1 (desktop) and x4 (low-end). The set is not in the repo: point LUMEN_PERF_RAW_DIR at a folder of RAWs
 * (LUMEN_PERF_RAW_COUNT files are used, default 12, so the browser profile's storage quota is not exhausted by the
 * copies of the originals a browser-storage project keeps). Numbers land in the annotations.
 */
const DIR = process.env.LUMEN_PERF_RAW_DIR
const COUNT = Number(process.env.LUMEN_PERF_RAW_COUNT ?? 12)

/** Bound on any single main-thread long task, ms (software-GL harness, ADR-0018 addendum). */
const MAX_LONG_TASK_MS = 1200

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

for (const [profile, rate] of [
  ["desktop", 1],
  ["low-end", 4]
] as const) {
  test(`RAW batch import (${profile}): first photo fast, long tasks bounded`, async ({ page }) => {
    test.skip(!DIR, "set LUMEN_PERF_RAW_DIR to a folder of RAW files")
    test.setTimeout(600_000)
    const files = readdirSync(DIR!)
      .filter(f => /\.(cr2|cr3|nef|arw|dng|rw2|raf|orf)$/i.test(f))
      .sort()
      .slice(0, COUNT)
      .map(f => join(DIR!, f))
    expect(files.length).toBeGreaterThan(0)

    await page.addInitScript(() => {
      const w = window as never as W
      w.__lt = []
      new PerformanceObserver(l =>
        l.getEntries().forEach(e => w.__lt.push({ s: e.startTime, d: Math.round(e.duration) }))
      ).observe({ type: "longtask" })
    })
    await page.goto("/")
    await page.getByRole("button", { name: /new project/i }).click()
    await page.getByRole("textbox").first().fill(`import-${profile}`)
    await page.getByRole("button", { name: "Create" }).click()
    await page.waitForSelector('input[type="file"]', { state: "attached" })
    await page.locator('input[type="file"]').setInputFiles(files)
    await throttle(page, rate)

    const t0 = await page.evaluate(() => performance.now())
    await page
      .getByRole("button", { name: /^Import( \d+)?/ })
      .last()
      .click()
    await page.getByRole("gridcell").first().waitFor({ timeout: 120_000 })
    const firstPhotoMs = Math.round((await page.evaluate(() => performance.now())) - t0)
    // Done when the status bar's "Importing…" operation is gone; the catalog count there is the number that got in
    // (a file can fail, e.g. on a slow device), and the grid is virtualised so its cells are not that number.
    await expect(page.getByText(/Importing/)).toHaveCount(0, { timeout: 580_000 })
    const imported = Number(
      /^(\d+) photos?$/.exec(
        (await page
          .getByText(/^\d+ photos?$/)
          .first()
          .textContent()) ?? ""
      )?.[1]
    )
    const totalMs = Math.round((await page.evaluate(() => performance.now())) - t0)

    const lt = await page.evaluate(t => (window as never as W).__lt.filter(x => x.s >= t).map(x => x.d), t0)
    // Background warm-up (stage B): how long until every RAW has its linear source, and what it costs the main thread.
    const warmStart = await page.evaluate(() => performance.now())
    await expect
      .poll(
        () =>
          page.evaluate(async () => {
            const root = await navigator.storage.getDirectory()
            let n = 0
            const walk = async (dir: FileSystemDirectoryHandle): Promise<void> => {
              for await (const [name, h] of dir as unknown as AsyncIterable<[string, FileSystemHandle]>) {
                if (h.kind === "directory") await walk(h as FileSystemDirectoryHandle)
                else if (name.endsWith("-pv2.lin")) n++
              }
            }
            await walk(root)
            return n
          }),
        { timeout: 300_000, intervals: [2000] }
      )
      .toBe(files.length)
    const warmMs = Math.round((await page.evaluate(() => performance.now())) - warmStart)
    const warmLt = await page.evaluate(
      t => (window as never as W).__lt.filter(x => x.s >= t).map(x => x.d),
      warmStart
    )

    const a = test.info().annotations
    a.push({
      type: "warm-up",
      description: `${warmMs}ms for ${files.length}; long-tasks count=${warmLt.length} total=${warmLt.reduce((x, y) => x + y, 0)}ms max=${Math.max(0, ...warmLt)}ms`
    })
    a.push({ type: "files", description: `${imported} of ${files.length} imported` })
    a.push({ type: "first-photo-ms", description: String(firstPhotoMs) })
    a.push({ type: "total-ms", description: `${totalMs} (${Math.round(totalMs / files.length)} per file)` })
    a.push({
      type: "long-tasks",
      description: `count=${lt.length} total=${lt.reduce((x, y) => x + y, 0)}ms max=${Math.max(0, ...lt)}ms`
    })
    console.warn(
      `IMPORT-PERF ${profile} ` + JSON.stringify(Object.fromEntries(a.map(x => [x.type, x.description])))
    )
    expect(imported).toBe(files.length)
    expect(Math.max(0, ...lt, ...warmLt)).toBeLessThan(MAX_LONG_TASK_MS)
  })
}
