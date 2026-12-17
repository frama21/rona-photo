/**
 * One sample of the before / after comparison of the headless core (ADR-0058), taken on a PRODUCTION build.
 *   COMPARE_OUT=/path/runs.jsonl COMPARE_LABEL=before E2E_PORT=4274 \
 *     bunx playwright test --project=perf e2e/perf/headless-compare.spec.ts --workers=1
 * Everything is driven through the UI, so the same file measures an old build and a new one; each test appends one line
 * to COMPARE_OUT and the caller alternates the builds and repeats. Without COMPARE_OUT the file is skipped.
 * Chromium renders with SwiftShader (forced below): the numbers compare builds on one machine, they are not a GPU's.
 */
import { expect, test, type Page } from "@playwright/test"
import { fileURLToPath } from "node:url"
import { dragStats, installProbe, responseMs, settle, type Probe } from "./frame-probe"
import {
  createProject,
  exportAll,
  importGenerated,
  median,
  opfsEntries,
  pct,
  projectWith,
  record,
  SIZES,
  writeBigDb
} from "./helpers"

const BASE = `http://localhost:${process.env.E2E_PORT ?? 4174}`
const RAW = fileURLToPath(new URL("../fixtures/raw/lx7.rw2", import.meta.url))
const IMPORT_COUNT = 12

test.use({
  viewport: { width: 1440, height: 900 },
  launchOptions: {
    args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"]
  }
})
test.skip(!process.env.COMPARE_OUT, "set COMPARE_OUT to the JSONL file that collects the samples")

test("cold load", async ({ page }) => {
  // Idle: the chunks the Welcome screen asks for after its first paint belong to the initial load too, so wait until
  // the resource list stops growing between two samples.
  await page.goto(BASE)
  await expect(page.getByRole("button", { name: /new project/i })).toBeVisible()
  let seen = -1
  await expect
    .poll(
      async () => {
        const n = await page.evaluate(() => performance.getEntriesByType("resource").length)
        const quiet = n === seen
        seen = n
        return quiet
      },
      { intervals: [500], timeout: 30_000 }
    )
    .toBe(true)
  record(
    await page.evaluate(() => {
      const res = performance.getEntriesByType("resource") as PerformanceResourceTiming[]
      const js = res.filter(r => /\.js(\?|$)/.test(r.name)).reduce((a, r) => a + r.decodedBodySize, 0)
      return {
        initialJsKB: js / 1000,
        fcpMs: performance.getEntriesByName("first-contentful-paint")[0]?.startTime ?? 0
      }
    })
  )
})

test("import, slider, preset, undo, photo switch, thumbnail", async ({ page }) => {
  test.setTimeout(600_000)
  await installProbe(page)
  await page.goto(BASE)
  await createProject(page, "compare")

  await importGenerated(page, ...SIZES[12], IMPORT_COUNT)
  const start = await page.evaluate(() => performance.now())
  await page.getByRole("gridcell").first().waitFor({ timeout: 120_000 })
  const importFirstMs = (await page.evaluate(() => performance.now())) - start
  await expect(page.getByText(/Importing/)).toHaveCount(0, { timeout: 300_000 })
  const importTotalMs = (await page.evaluate(() => performance.now())) - start
  await expect(page.getByRole("gridcell")).toHaveCount(IMPORT_COUNT)
  const importLongTaskMs = await page.evaluate(
    t => (window as never as Probe).__p.long.filter(l => l.at >= t).reduce((a, l) => a + l.ms, 0),
    start
  )

  await page.getByRole("gridcell").first().dblclick()
  const slider = page.getByRole("slider", { name: "Exposure", exact: true })
  await slider.waitFor({ timeout: 60_000 })
  await page.getByText("Loading image…").waitFor({ state: "detached", timeout: 60_000 })
  await settle(page)

  const box = (await slider.boundingBox())!
  const y = box.y + box.height / 2
  const x = (i: number) => box.x + box.width * (0.5 + 0.35 * Math.sin((i / 150) * Math.PI * 4))
  await page.mouse.move(x(0), y)
  await settle(page)
  await page.mouse.down()
  const dragStart = await page.evaluate(() => performance.now())
  for (let i = 1; i <= 150; i++) {
    await page.mouse.move(x(i), y)
    await page.waitForTimeout(8) // NOSONAR: paced pointer drag
  }
  const drag = await dragStats(page, dragStart)
  await page.mouse.up()
  expect(drag.latency.length, "the probe saw the drag's frames").toBeGreaterThan(5)

  await page.getByRole("button", { name: "Presets", exact: true }).first().click()
  const preset: number[] = []
  const thumbnail: number[] = []
  const undo: number[] = []
  for (const name of ["Warm Sunset", "Cool Fade", "Vivid Pop", "B&W Punch"]) {
    const row = page.getByRole("button", { name, exact: true }).first()
    await row.hover()
    await page.waitForTimeout(3000) // NOSONAR: the previous edit's thumbnail is written before the next is timed
    await settle(page)
    const replaced = page.evaluate(
      () =>
        new Promise<number>(resolve => {
          const img = () =>
            document.querySelector<HTMLImageElement>('[role="option"][aria-selected="true"] img')?.src
          const before = img()
          let from = 0
          window.addEventListener("click", e => (from = e.timeStamp), { capture: true, once: true })
          const tick = () => {
            const now = img()
            if (from && now && now !== before) resolve(performance.now() - from)
            else requestAnimationFrame(tick)
          }
          tick()
        })
    )
    await row.click()
    preset.push(await responseMs(page))
    thumbnail.push(await replaced)
  }
  for (let i = 0; i < 4; i++) {
    await settle(page)
    await page.keyboard.press("ControlOrMeta+z")
    undo.push(await responseMs(page))
  }

  const photoSwitch: number[] = []
  const strip = page.getByRole("listbox", { name: "Filmstrip" }).getByRole("option")
  for (const i of [1, 2, 3, 4, 5]) {
    await strip.nth(i).hover()
    await page.waitForTimeout(1000) // NOSONAR: neighbours are preloaded, as when a person looks at a photo
    await settle(page)
    await strip.nth(i).click()
    photoSwitch.push(await responseMs(page, true))
  }

  record({
    importFirstMs,
    importTotalMs,
    importPerMinute: (IMPORT_COUNT / importTotalMs) * 60_000,
    importLongTaskMs,
    sliderMedianMs: median(drag.latency),
    sliderP95Ms: pct(drag.latency, 0.95),
    sliderFps: drag.fps,
    sliderLongTaskMs: drag.longTaskMs,
    presetMs: median(preset),
    undoMs: median(undo),
    photoSwitchMs: median(photoSwitch),
    thumbnailMs: median(thumbnail)
  })
})

test("cold RAW open", async ({ page }) => {
  test.setTimeout(240_000)
  // Data Saver switches the warm-up off, so the first open is cold (see raw-cold-open.spec.ts).
  await page.addInitScript(() =>
    Object.defineProperty(navigator, "connection", {
      value: { saveData: true, addEventListener() {} },
      configurable: true
    })
  )
  await page.goto(BASE)
  await createProject(page, "compare-raw")
  await page.locator('input[type="file"]').first().setInputFiles(RAW)
  await page
    .getByRole("button", { name: /^Import( \d+)?/ })
    .last()
    .click()
  await page.getByRole("gridcell").first().waitFor({ timeout: 60_000 })
  await expect(page.getByText(/Importing/)).toHaveCount(0, { timeout: 120_000 })
  const t0 = Date.now()
  await page.getByRole("gridcell").first().dblclick()
  await page.getByRole("application", { name: "Image viewer" }).waitFor({ timeout: 60_000 })
  await expect(page.getByText("Loading image…")).toHaveCount(0, { timeout: 120_000 })
  const rawShownMs = Date.now() - t0
  await expect(page.getByText(/Refining…|Preview — loading the RAW…/)).toHaveCount(0, { timeout: 120_000 })
  record({ rawShownMs, rawFinalMs: Date.now() - t0 })
})

for (const mp of [12, 24, 48] as const)
  test(`export ${mp} MP`, async ({ page }) => {
    test.setTimeout(600_000)
    await projectWith(page, ...SIZES[mp], 1)
    const download = page.waitForEvent("download", { timeout: 300_000 })
    const t0 = Date.now()
    await exportAll(page, false)
    await download
    const seconds = (Date.now() - t0) / 1000
    record({ [`export${mp}S`]: seconds, [`export${mp}MPs`]: mp / seconds })
  })

/**
 * Opens the 10,000-photo project from the start page and selects its first photo.
 * @param page - The page.
 * @returns From the click to the first frame with the grid, in ms.
 */
async function openBig(page: Page): Promise<number> {
  const card = page.getByText("compare-10k").first()
  await card.waitFor()
  // In place before the click: a busy page can handle input ahead of a script still on its way, and miss it for ever.
  await page.evaluate(() => {
    ;(window as never as { __timed: Promise<number> }).__timed = new Promise<number>(resolve => {
      let from = 0
      window.addEventListener("click", e => (from = e.timeStamp), { capture: true, once: true })
      const tick = () => {
        if (from && document.querySelector('[role="grid"][aria-label="Photo grid"] > div'))
          requestAnimationFrame(() => resolve(performance.now() - from))
        else requestAnimationFrame(tick)
      }
      tick()
    })
  })
  await card.click()
  const ms = await page.evaluate(() => (window as never as { __timed: Promise<number> }).__timed)
  await page.getByRole("gridcell").first().click()
  return ms
}

/**
 * Rates the selected photo and waits for the save.
 * @param page - The page.
 * @param stars - The rating to give; it must differ from the photo's own.
 * @returns From the key to "Saved", in ms (the app waits 3 s before it saves a project this large).
 */
async function saveRating(page: Page, stars: number): Promise<number> {
  await page.waitForTimeout(2000) // NOSONAR: the previous save and its idle work are over
  await page.evaluate(() => {
    ;(window as never as { __timed: Promise<number> }).__timed = new Promise<number>(resolve => {
      let from = 0
      let saving = false
      window.addEventListener("keydown", e => (from ||= e.timeStamp), { capture: true })
      const tick = () => {
        const text = document.querySelector('[role="status"]')?.textContent ?? ""
        if (from && /saving/i.test(text)) saving = true
        if (saving && /saved/i.test(text)) resolve(performance.now() - from)
        else requestAnimationFrame(tick)
      }
      tick()
    })
  })
  await page.keyboard.press(`Shift+${stars}`)
  return page.evaluate(() => (window as never as { __timed: Promise<number> }).__timed)
}

test("project with 10,000 photos", async ({ page }) => {
  test.setTimeout(300_000)
  await page.goto(BASE)
  const before = await opfsEntries(page)
  await createProject(page, "compare-10k")
  const id = (await opfsEntries(page)).find(k => !before.includes(k))!
  await page.waitForTimeout(1500) // NOSONAR: let the initial DB write land
  await writeBigDb(page, id, 10_000, "compare-10k", true)
  await page.goto(BASE)
  const open10kMs = await openBig(page)
  const save10kFirstMs = await saveRating(page, 3) // the project was written without checksums: every shard is rewritten
  const save10kMs = await saveRating(page, 4)
  const cdp = await page.context().newCDPSession(page)
  await cdp.send("HeapProfiler.enable")
  await cdp.send("HeapProfiler.collectGarbage")
  const heap10kMB = await page.evaluate(
    () => (performance as never as { memory: { usedJSHeapSize: number } }).memory.usedJSHeapSize / 1e6
  )
  await page.goto(BASE)
  const open10kAgainMs = await openBig(page) // now in the format this build writes
  const save10kReopenMs = await saveRating(page, 5)
  expect(open10kMs + open10kAgainMs + save10kFirstMs + save10kMs + save10kReopenMs + heap10kMB).toBeGreaterThan(0)
  record({ open10kMs, open10kAgainMs, save10kFirstMs, save10kMs, save10kReopenMs, heap10kMB })
})
