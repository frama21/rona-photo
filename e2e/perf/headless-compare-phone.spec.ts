/**
 * The phone half of headless-compare.spec.ts: one sample on a real Android GPU, in the phone's own Chrome.
 *   adb reverse tcp:4274 tcp:4274 && adb forward tcp:9333 localabstract:chrome_devtools_remote
 *   COMPARE_CDP=http://127.0.0.1:9333 COMPARE_OUT=… COMPARE_LABEL=… E2E_PORT=4274 \
 *     pnpm exec playwright test --project=perf e2e/perf/headless-compare-phone.spec.ts --workers=1
 * Chrome must be in the foreground with the screen on. The test opens its own tab, clears only the storage of the tested
 * origin, and closes the tab. The drag is a real touch (`adb shell input swipe`), so the network adds nothing to it.
 */
import { chromium, expect, test, type Browser, type Page } from "@playwright/test"
import { execFileSync } from "node:child_process"
import { fileURLToPath } from "node:url"
import { dragStats, installProbe, responseMs, settle, type Probe } from "./frame-probe"
import { createProject, exportAll, importGenerated, median, pct, record, SIZES } from "./helpers"

const BASE = `http://localhost:${process.env.E2E_PORT ?? 4174}`
const RAW = fileURLToPath(new URL("../fixtures/raw/lx7.rw2", import.meta.url))
const adb = (...args: string[]) => execFileSync("adb", ["shell", ...args]).toString()

test.skip(!process.env.COMPARE_CDP || !process.env.COMPARE_OUT, "set COMPARE_CDP (a phone) and COMPARE_OUT")
test.describe.configure({ mode: "serial" })

let browser: Browser
let page: Page

/** Deletes what earlier samples stored for the tested origin. */
async function clearOrigin(): Promise<void> {
  const cdp = await page.context().newCDPSession(page)
  await cdp.send("Storage.clearDataForOrigin", { origin: BASE, storageTypes: "all" })
  await cdp.detach()
}

/** Opens the app and waits until its offline files are stored: that download would compete with what is timed. */
async function openApp(): Promise<void> {
  await page.goto(BASE)
  await page.evaluate(() => navigator.serviceWorker.ready.then(() => undefined))
}

test.beforeEach(async () => {
  browser = await chromium.connectOverCDP(process.env.COMPARE_CDP!)
  page = await browser.contexts()[0].newPage()
  await clearOrigin()
})
test.afterEach(async () => {
  await page.goto("about:blank")
  await clearOrigin()
  await page.close()
  await browser.close()
})

test("phone: slider, preset, undo, photo switch", async () => {
  test.setTimeout(300_000)
  await installProbe(page)
  await openApp()
  await createProject(page, "compare")
  await importGenerated(page, ...SIZES[12], 6)
  const start = await page.evaluate(() => performance.now())
  await page.getByRole("gridcell").first().waitFor({ timeout: 120_000 })
  await expect(page.getByText(/^Imported 6 photos/)).toBeVisible({ timeout: 120_000 })
  const importTotalMs = (await page.evaluate(() => performance.now())) - start

  await page.getByRole("gridcell").first().click()
  const viewer = page.getByRole("application", { name: "Image viewer" })
  await viewer.waitFor()
  await page.getByRole("button", { name: "Edit", exact: true }).click()
  const slider = page.getByRole("slider", { name: "Exposure", exact: true })
  await slider.waitFor()
  await settle(page)

  // Page to screen: a real tap on the photo tells where the page starts on the screen.
  const dpr = await page.evaluate(() => devicePixelRatio)
  const view = (await viewer.boundingBox())!
  const tapX = Math.round((view.x + view.width / 2) * dpr)
  const tapY = Math.round((view.y + view.height) * dpr)
  adb("input", "tap", String(tapX), String(tapY))
  const at = await page.evaluate(() => (window as never as Probe).__p.at)
  const top = tapY - at.y * dpr
  const box = (await slider.boundingBox())!
  const width = await page.evaluate(() => innerWidth)
  const y = String(Math.round((box.y + box.height / 2) * dpr + top))
  const latency: number[] = []
  const fps: number[] = []
  for (const [from, to] of [
    [0.3, 0.8],
    [0.8, 0.3],
    [0.3, 0.8]
  ]) {
    await settle(page)
    const t = await page.evaluate(() => performance.now())
    adb(
      "input",
      "swipe",
      String(Math.round(width * from * dpr)),
      y,
      String(Math.round(width * to * dpr)),
      y,
      "2500"
    )
    const drag = await dragStats(page, t)
    latency.push(...drag.latency)
    fps.push(drag.fps)
  }
  expect(latency.length, "the probe saw the drag's frames").toBeGreaterThan(30)

  await page.getByRole("button", { name: "Presets", exact: true }).click()
  const preset: number[] = []
  const undo: number[] = []
  for (const name of ["Warm Sunset", "Cool Fade", "Vivid Pop", "B&W Punch"]) {
    await page.waitForTimeout(2000) // NOSONAR: the previous edit's thumbnail is written before the next is timed
    await settle(page)
    await page.getByRole("button", { name, exact: true }).click()
    preset.push(await responseMs(page))
  }
  for (let i = 0; i < 4; i++) {
    await settle(page)
    await page.getByRole("button", { name: "Undo", exact: true }).click()
    undo.push(await responseMs(page))
  }
  const photoSwitch: number[] = []
  for (let i = 0; i < 5; i++) {
    await page.waitForTimeout(1000) // NOSONAR: neighbours are preloaded, as when a person looks at a photo
    await settle(page)
    await page.keyboard.press("ArrowRight")
    photoSwitch.push(await responseMs(page, true))
  }
  record({
    backend: await page.evaluate(() => (window as never as Probe).__p.backend),
    batteryC: Number(/temperature: (\d+)/.exec(adb("dumpsys", "battery"))?.[1]) / 10,
    importTotalMs,
    sliderMedianMs: median(latency),
    sliderP95Ms: pct(latency, 0.95),
    sliderFps: median(fps),
    presetMs: median(preset),
    undoMs: median(undo),
    photoSwitchMs: median(photoSwitch)
  })
})

test("phone: cold RAW open", async () => {
  test.setTimeout(240_000)
  await page.addInitScript(() =>
    Object.defineProperty(navigator, "connection", {
      value: { saveData: true, addEventListener() {} },
      configurable: true
    })
  )
  await openApp()
  await createProject(page, "compare-raw")
  await page.locator('input[type="file"]').first().setInputFiles(RAW)
  await page
    .getByRole("button", { name: /^Import( \d+)?/ })
    .last()
    .click()
  await expect(page.getByText(/^Imported 1 photo/)).toBeVisible({ timeout: 120_000 })
  const t0 = Date.now()
  await page.getByRole("gridcell").first().click()
  await page.getByRole("application", { name: "Image viewer" }).waitFor({ timeout: 60_000 })
  await expect(page.getByText("Loading image…")).toHaveCount(0, { timeout: 120_000 })
  const rawShownMs = Date.now() - t0
  await expect(page.getByText(/Refining…|Preview — loading the RAW…/)).toHaveCount(0, { timeout: 120_000 })
  record({ rawShownMs, rawFinalMs: Date.now() - t0 })
})

for (const mp of [12, 24] as const)
  test(`phone: export ${mp} MP`, async () => {
    test.setTimeout(300_000)
    await page.addInitScript(() => {
      Object.defineProperty(navigator, "canShare", { value: () => true, configurable: true })
      Object.defineProperty(navigator, "share", { value: async () => undefined, configurable: true })
    })
    await openApp()
    await createProject(page, "compare-export")
    await importGenerated(page, ...SIZES[mp], 1)
    await expect(page.getByText(/^Imported 1 photo/)).toBeVisible({ timeout: 120_000 })
    const t0 = Date.now()
    await exportAll(page, true)
    await page.getByRole("heading", { name: "Exports ready" }).waitFor({ timeout: 240_000 })
    const seconds = (Date.now() - t0) / 1000
    record({ [`export${mp}S`]: seconds, [`export${mp}MPs`]: mp / seconds })
  })
