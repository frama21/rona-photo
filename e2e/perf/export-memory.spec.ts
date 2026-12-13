/**
 * Tiled export memory and speed on the PRODUCTION build (ADR-0026, REQ-FTR-004).
 *   pnpm build && pnpm exec playwright test --project=perf e2e/perf/export-memory.spec.ts   -> perf/export.json
 * 1. Soak: five synthetic 48 MP photos exported in one batch with the constrained (phone) profile. Memory is the
 *    resident size of Chromium's renderer processes (the page, its workers, WASM heaps and decoded bitmaps all live
 *    there; it is what Android's low-memory killer and iOS jetsam judge), sampled every second via CDP process ids and
 *    `ps`. The peak above the idle baseline is recorded against the 150 MB render budget; memory must fall back after
 *    the batch (no leak across photos).
 * 2. Timing: one photo at 12, 24 and 48 MP on the constrained and the standard profile, unthrottled and with the CPU
 *    throttled 4× as a low-end proxy. Chromium renders with SwiftShader here, so times are pessimistic for real GPUs.
 * Sources are generated at test time (no huge binaries in the repo).
 */
import { test, expect, type Browser, type CDPSession, type Page } from "@playwright/test"
import { gpuMeta } from "./gpu-meta"
import { execFileSync } from "node:child_process"
import { mkdirSync, readFileSync, writeFileSync, existsSync } from "node:fs"

const BASE = `http://localhost:${process.env.E2E_PORT ?? 4174}`
const BUDGET_MB = 150
const PHONE = { viewport: { width: 393, height: 852 }, hasTouch: true, isMobile: true }
const DESKTOP = { viewport: { width: 1440, height: 900 } }
const SIZES = { 12: [4032, 3024], 24: [6000, 4000], 48: [8064, 6048] } as const
type Result = Record<string, unknown>

/**
 * Saves a result section into perf/export.json.
 * @param key - Section name.
 * @param value - Its data.
 */
function save(key: string, value: unknown) {
  mkdirSync("perf", { recursive: true })
  const file = "perf/export.json"
  const all = existsSync(file) ? (JSON.parse(readFileSync(file, "utf8")) as Result) : {}
  all[key] = value
  all.generatedAt = new Date().toISOString()
  writeFileSync(file, `${JSON.stringify(all, null, 2)}\n`)
}

/**
 * New OPFS project with `count` generated photos of `w × h` imported, the share sheet stubbed.
 * @param page - The page.
 * @param w - Width.
 * @param h - Height.
 * @param count - Photos.
 */
async function projectWith(page: Page, w: number, h: number, count: number) {
  await page.addInitScript(() => {
    Object.defineProperty(navigator, "canShare", { value: () => true, configurable: true })
    Object.defineProperty(navigator, "share", { value: async () => undefined, configurable: true })
  })
  await page.goto(`${BASE}/`)
  await page.getByRole("button", { name: /new project/i }).click()
  await page.getByRole("textbox").first().fill(`export-${w}`)
  await page.getByRole("button", { name: "Create" }).click()
  await page.waitForSelector('input[type="file"]', { state: "attached" })
  await page.evaluate(
    async ([w, h, count]) => {
      const dt = new DataTransfer()
      for (let i = 0; i < count; i++) {
        const c = new OffscreenCanvas(w, h)
        const ctx = c.getContext("2d")!
        const g = ctx.createLinearGradient(0, 0, w, h)
        g.addColorStop(0, `hsl(${i * 60}, 60%, 40%)`)
        g.addColorStop(1, `hsl(${i * 60 + 120}, 60%, 60%)`)
        ctx.fillStyle = g
        ctx.fillRect(0, 0, w, h)
        for (let k = 0; k < 200; k++) {
          ctx.fillStyle = `hsl(${(k * 37) % 360}, 70%, 50%)`
          ctx.fillRect((k * 997) % w, (k * 613) % h, w / 20, h / 30)
        }
        const blob = await c.convertToBlob({ type: "image/jpeg", quality: 0.9 })
        c.width = c.height = 1
        dt.items.add(new File([blob], `synthetic-${w}x${h}-${i + 1}.jpg`, { type: "image/jpeg" }))
      }
      const input = document.querySelector('input[type="file"]') as HTMLInputElement
      input.files = dt.files
      input.dispatchEvent(new Event("change", { bubbles: true }))
    },
    [w, h, count] as const
  )
  await page
    .getByRole("button", { name: /^Import( \d+)?/ })
    .last()
    .click()
  await expect(page.getByRole("gridcell")).toHaveCount(count, { timeout: 600_000 })
}

/**
 * Selects every photo and starts the export (Share / Save on a phone, Downloads on a desktop).
 * @param page - The page.
 * @param phone - Phone layout.
 */
async function exportAll(page: Page, phone: boolean) {
  if (phone) {
    await page.getByRole("button", { name: "Select", exact: true }).click()
    for (const cell of await page.getByRole("gridcell").all()) await cell.click()
  } else {
    await page.getByRole("gridcell").first().click()
    await page.keyboard.press("ControlOrMeta+a")
  }
  await page.getByRole("button", { name: "Export", exact: true }).first().click()
  const dialog = page.getByRole("dialog")
  await dialog.waitFor()
  if (!phone) {
    await dialog.getByRole("button", { name: /download/i }).click()
  }
  await dialog
    .getByRole("button", { name: /^Export/ })
    .last()
    .click()
}

/**
 * Resident memory of Chromium's renderer processes, in MB.
 * @param cdp - A browser-level CDP session.
 * @returns Megabytes.
 */
async function rendererMB(cdp: CDPSession): Promise<number> {
  const { processInfo } = (await cdp.send("SystemInfo.getProcessInfo")) as {
    processInfo: Array<{ type: string; id: number }>
  }
  let kb = 0
  for (const p of processInfo.filter(p => p.type === "renderer"))
    kb += Number(
      execFileSync("ps", ["-o", "rss=", "-p", String(p.id)])
        .toString()
        .trim() || 0
    )
  return kb / 1024
}

test("48 MP batch of 5 on the phone profile stays within budget and returns to baseline", async ({ browser }) => {
  test.setTimeout(3_600_000)
  const context = await browser.newContext(PHONE)
  const page = await context.newPage()
  const cdp = await browser.newBrowserCDPSession()
  await projectWith(page, ...SIZES[48], 5)
  // Idle baseline: after a forced GC, the lowest resident size over 10 s (import leaves garbage behind).
  const pageCdp = await context.newCDPSession(page)
  let baseline = Infinity
  for (let i = 0; i < 10; i++) {
    await pageCdp.send("HeapProfiler.collectGarbage")
    await page.waitForTimeout(1000) // NOSONAR: memory measurement, let GC settle
    baseline = Math.min(baseline, await rendererMB(cdp))
  }

  const started = Date.now()
  await exportAll(page, true)
  const samples: Array<{ t: number; mb: number; ready: number }> = []
  const queue = page.getByRole("region", { name: /Export/ })
  for (;;) {
    const ready = await queue.getByRole("button", { name: /^Share synthetic/ }).count()
    samples.push({ t: (Date.now() - started) / 1000, mb: (await rendererMB(cdp)) - baseline, ready })
    if (await queue.getByRole("heading", { name: "Exports ready" }).count()) break
    await page.waitForTimeout(1000) // NOSONAR: memory sampling interval
  }
  const failures = await queue
    .getByRole("listitem")
    .filter({ hasText: /could not|not enough|stopped/i })
    .count()
  await page.waitForTimeout(3000) // NOSONAR: memory measurement, let buffers be released
  const after = (await rendererMB(cdp)) - baseline
  const peak = Math.max(...samples.map(s => s.mb))
  const seconds = (Date.now() - started) / 1000
  save("meta", await gpuMeta(browser))
  save("soak48", { baselineMB: baseline, peakAboveBaselineMB: peak, afterMB: after, seconds, samples })
  console.warn(
    `[export soak] baseline ${baseline.toFixed(0)} MB, peak +${peak.toFixed(0)} MB, after +${after.toFixed(0)} MB, ${seconds.toFixed(0)} s`
  )
  expect(failures).toBe(0)
  expect(peak, "peak above idle baseline (MB)").toBeLessThanOrEqual(BUDGET_MB)
  expect(after, "memory returns to baseline after the batch (MB)").toBeLessThanOrEqual(40)
  await context.close()
})

/**
 * Time to export one photo of `mp` megapixels.
 * @param browser - The browser.
 * @param mp - 12, 24 or 48.
 * @param phone - Constrained (phone) profile.
 * @param cpu - CPU throttling rate.
 * @returns Seconds from Export to the file being ready.
 */
async function timeOne(browser: Browser, mp: keyof typeof SIZES, phone: boolean, cpu: number): Promise<number> {
  const context = await browser.newContext(phone ? PHONE : { ...DESKTOP, acceptDownloads: true })
  const page = await context.newPage()
  await projectWith(page, ...SIZES[mp], 1)
  const cdp = await context.newCDPSession(page)
  await cdp.send("Emulation.setCPUThrottlingRate", { rate: cpu })
  const started = Date.now()
  if (phone) {
    await exportAll(page, true)
    await page.getByRole("heading", { name: "Exports ready" }).waitFor({ timeout: 900_000 })
  } else {
    const download = page.waitForEvent("download", { timeout: 900_000 })
    await exportAll(page, false)
    await download
  }
  const seconds = (Date.now() - started) / 1000
  await context.close()
  return seconds
}

test("export time for 12 / 24 / 48 MP on both profiles, normal and 4× CPU throttled", async ({ browser }) => {
  test.setTimeout(3_600_000)
  const out: Result[] = []
  for (const mp of [12, 24, 48] as const)
    for (const phone of [true, false])
      for (const cpu of [1, 4]) {
        const seconds = await timeOne(browser, mp, phone, cpu)
        out.push({ mp, profile: phone ? "constrained" : "standard", cpu, seconds })
        console.warn(
          `[export time] ${mp} MP ${phone ? "constrained" : "standard"} cpu×${cpu}: ${seconds.toFixed(1)} s`
        )
      }
  save("meta", await gpuMeta(browser))
  save("timings", out)
})
