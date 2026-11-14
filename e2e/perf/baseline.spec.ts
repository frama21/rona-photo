/**
 * Performance baseline of the PRODUCTION build (WP-0.3, REQ-PRF-002/006).
 *   pnpm build && pnpm test:perf         -> writes perf/baseline.json
 * Two profiles: `desktop` (unthrottled) and `low-end` (CPU 4x, Slow-4G for the cold load; PRD A-13).
 * Chromium here renders with SwiftShader, so GPU-bound numbers are pessimistic; the metrics that
 * matter for regression (JS scripting per frame, DOM node count, open time) are CPU-side.
 * The 10k catalog is written straight into OPFS in the real sharded format (no dev seeding code
 * ships to production), then opened through the normal UI path.
 */
import { test, expect, type Page, type BrowserContext, type CDPSession } from "@playwright/test"
import { gpuMeta } from "./gpu-meta"
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from "node:fs"
import { gzipSync } from "node:zlib"

const BASE = `http://localhost:${process.env.E2E_PORT ?? 4174}`
const PROFILES = { desktop: { cpu: 1, slow4g: false }, "low-end": { cpu: 4, slow4g: true } } as const
type Result = Record<string, unknown>

const median = (xs: number[]) => [...xs].sort((a, b) => a - b)[Math.floor(xs.length / 2)]
const pct = (xs: number[], p: number) =>
  [...xs].sort((a, b) => a - b)[Math.min(xs.length - 1, Math.floor(xs.length * p))]

async function throttle(cdp: CDPSession, cpu: number, slow4g: boolean) {
  await cdp.send("Emulation.setCPUThrottlingRate", { rate: cpu })
  await cdp.send("Network.enable")
  await cdp.send(
    "Network.emulateNetworkConditions",
    slow4g
      ? {
          offline: false,
          latency: 150,
          downloadThroughput: ((1.6 * 1024 * 1024) / 8) * 0.9,
          uploadThroughput: ((750 * 1024) / 8) * 0.9
        }
      : { offline: false, latency: 0, downloadThroughput: -1, uploadThroughput: -1 }
  )
}

/** S1: cold load of the Welcome screen, median of 3 fresh contexts. */
async function coldLoad(browserCtx: () => Promise<BrowserContext>, cpu: number, slow4g: boolean): Promise<Result> {
  const runs: Result[] = []
  for (let i = 0; i < 3; i++) {
    const ctx = await browserCtx()
    const page = await ctx.newPage()
    const cdp = await ctx.newCDPSession(page)
    await throttle(cdp, cpu, slow4g)
    await page.addInitScript(() => {
      const m = ((window as never as { __m: Record<string, number> }).__m = { lcp: 0, cls: 0 })
      new PerformanceObserver(l => l.getEntries().forEach(e => (m.lcp = e.startTime))).observe({
        type: "largest-contentful-paint",
        buffered: true
      })
      new PerformanceObserver(l =>
        l.getEntries().forEach(e => {
          const s = e as never as { hadRecentInput: boolean; value: number }
          if (!s.hadRecentInput) m.cls += s.value
        })
      ).observe({ type: "layout-shift", buffered: true })
    })
    await page.goto(BASE, { waitUntil: "load" })
    await page.waitForTimeout(2500) // NOSONAR: perf measurement, collect layout shifts after load
    runs.push(
      await page.evaluate(() => {
        const nav = performance.getEntriesByType("navigation")[0] as PerformanceNavigationTiming
        const res = performance.getEntriesByType("resource") as PerformanceResourceTiming[]
        const js = res.filter(r => /\.js(\?|$)/.test(r.name))
        const fcp = performance.getEntriesByName("first-contentful-paint")[0]?.startTime ?? 0
        const m = (window as never as { __m: Record<string, number> }).__m
        return {
          lcp: m.lcp,
          cls: m.cls,
          fcp,
          dcl: nav.domContentLoadedEventEnd,
          load: nav.loadEventEnd,
          requests: res.length,
          transferBytes: res.reduce((a, r) => a + r.transferSize, 0),
          js: js.map(r => ({ file: r.name.split("/").pop(), transfer: r.transferSize }))
        }
      })
    )
    await ctx.close()
  }
  const lcp = runs.map(r => r.lcp as number)
  const mid = runs.find(r => r.lcp === median(lcp))!
  return {
    lcpMs: Math.round(median(lcp)),
    fcpMs: Math.round(median(runs.map(r => r.fcp as number))),
    clsMax: Math.max(...runs.map(r => r.cls as number)),
    loadMs: Math.round(median(runs.map(r => r.load as number))),
    requests: mid.requests,
    transferBytes: mid.transferBytes,
    initialJs: mid.js
  }
}

async function createProject(page: Page, name: string) {
  await page.getByRole("button", { name: /new project/i }).click()
  await page.getByRole("textbox").first().fill(name)
  await page.getByRole("button", { name: "Create" }).click()
  await page
    .getByRole("button", { name: "Import photos" })
    .or(page.getByRole("button", { name: "Close" }))
    .first()
    .waitFor()
}

/** A real 4000x3000 JPEG (noise + gradient) built in the page and handed to the import input. */
async function importJpeg(page: Page) {
  await page.evaluate(async () => {
    const W = 4000,
      H = 3000
    const c = new OffscreenCanvas(W, H),
      ctx = c.getContext("2d")!
    const g = ctx.createLinearGradient(0, 0, W, H)
    g.addColorStop(0, "#284")
    g.addColorStop(0.5, "#c93")
    g.addColorStop(1, "#348")
    ctx.fillStyle = g
    ctx.fillRect(0, 0, W, H)
    let s = 7
    for (let i = 0; i < 4000; i++) {
      s = (Math.imul(s, 1664525) + 1013904223) >>> 0
      ctx.fillStyle = `hsl(${s % 360} 60% ${30 + ((s >> 8) % 40)}%)`
      ctx.fillRect((s >> 3) % W, (s >> 11) % H, 60 + (s % 200), 60 + ((s >> 5) % 200))
    }
    const blob = await c.convertToBlob({ type: "image/jpeg", quality: 0.9 })
    const dt = new DataTransfer()
    dt.items.add(new File([blob], "perf.jpg", { type: "image/jpeg" }))
    const input = document.querySelector('input[type="file"]') as HTMLInputElement
    input.files = dt.files
    input.dispatchEvent(new Event("change", { bubbles: true }))
  })
  await page
    .getByRole("button", { name: /^Import( \d+)?/ })
    .last()
    .click()
}

/** S4: drag the Exposure slider for ~3 s; scripting time per frame, max event duration, frames. */
async function sliderDrag(page: Page, cdp: CDPSession): Promise<Result> {
  const slider = page.getByRole("slider", { name: "Exposure", exact: true })
  await slider.waitFor({ timeout: 30000 })
  // The panel appears before the 12 MP source is decoded and the first frame drawn; measure steady state, not the
  // load (otherwise "max interaction" is whichever event happens to land on the decode).
  await page.getByText("Loading image…").waitFor({ state: "detached", timeout: 60000 })
  await page.waitForTimeout(1500) // NOSONAR: perf measurement, let the first frame go idle
  const box = (await slider.boundingBox())!
  const track = { x: box.x + box.width / 2, y: box.y + box.height / 2 }
  await page.evaluate(() => {
    const w = window as never as { __ev: number[]; __frames: number[]; __run: boolean }
    w.__ev = []
    w.__frames = []
    w.__run = true
    new PerformanceObserver(l => l.getEntries().forEach(e => w.__ev.push(e.duration))).observe({
      type: "event",
      durationThreshold: 16,
      buffered: false
    } as never)
    let last = performance.now()
    const tick = (t: number) => {
      w.__frames.push(t - last)
      last = t
      if (w.__run) requestAnimationFrame(tick)
    }
    requestAnimationFrame(tick)
  })
  const before = await cdp.send("Performance.getMetrics")
  const get = (m: typeof before, n: string) => m.metrics.find(x => x.name === n)!.value
  await page.mouse.move(track.x, track.y)
  await page.mouse.down()
  const steps = 90
  for (let i = 0; i <= steps; i++) {
    const x = track.x + Math.sin((i / steps) * Math.PI * 4) * (box.width * 0.35)
    await page.mouse.move(x, track.y)
    await page.waitForTimeout(30) // NOSONAR: perf measurement, paced pointer drag
  }
  await page.mouse.up()
  const after = await cdp.send("Performance.getMetrics")
  const out = await page.evaluate(() => {
    const w = window as never as { __ev: number[]; __frames: number[]; __run: boolean }
    w.__run = false
    return { ev: w.__ev, frames: w.__frames.slice(2) }
  })
  const secs = get(after, "Timestamp") - get(before, "Timestamp")
  return {
    scriptingMsPerFrame: Number(
      (
        ((get(after, "ScriptDuration") - get(before, "ScriptDuration")) * 1000) /
        Math.max(1, out.frames.length)
      ).toFixed(2)
    ),
    scriptingShareOfWall: Number(
      ((get(after, "ScriptDuration") - get(before, "ScriptDuration")) / secs).toFixed(3)
    ),
    frames: out.frames.length,
    frameP50: Math.round(median(out.frames)),
    frameP95: Math.round(pct(out.frames, 0.95)),
    maxInteractionMs: out.ev.length ? Math.round(Math.max(...out.ev)) : 0,
    slowInteractions: out.ev.length
  }
}

/** Writes a 10k-image project DB into OPFS in the app's sharded format. */
async function writeBigDb(page: Page, projectId: string, count: number, name: string) {
  await page.evaluate(
    async ([id, n, nm]) => {
      const root = await navigator.storage.getDirectory()
      const dir = await root.getDirectoryHandle(id as string)
      const write = async (file: string, text: string) => {
        const fh = await dir.getFileHandle(file, { create: true })
        const w = await fh.createWritable()
        await w.write(text)
        await w.close()
      }
      const def = JSON.parse(await (await (await dir.getFileHandle("project-db.json")).getFile()).text())
      const zero = def.images[0]
      const day = (i: number) => new Date(Date.UTC(2024, 0, 1 + (i % 700))).toISOString()
      const image = (i: number) => ({
        id: `00000000-0000-4000-8000-${String(i).padStart(12, "0")}`,
        fileName: `IMG_${String(i).padStart(5, "0")}.jpg`,
        relativePath: `s/IMG_${i}.jpg`,
        fileSize: 5e6,
        mimeType: "image/jpeg",
        dimensions: { width: 6000, height: 4000 },
        captureDate: day(i),
        importDate: day(i),
        exif: {
          camera: "ILCE-7M4",
          lens: "FE 35mm",
          iso: 100 * (1 + (i % 32)),
          aperture: 2.8,
          shutter: 0.004,
          focalLength: 35
        },
        rating: i % 6,
        colorLabel: ["none", "red", "yellow", "green", "blue", "purple"][i % 6],
        flag: "none",
        keywords: i % 3 ? ["Trip/Bali"] : [],
        metadata: {},
        editSettings: zero?.editSettings ?? {},
        masks: [],
        snapshots: [],
        history: [],
        historyIndex: -1,
        phash: String(i).padStart(16, "0"),
        isRaw: false,
        unsupported: false,
        missing: false,
        processed: false
      })
      const images = Array.from({ length: n as number }, (_, i) => image(i))
      const chunks = Math.ceil((n as number) / 500)
      for (let c = 0; c < chunks; c++)
        await write(
          `images-${String(c).padStart(3, "0")}.json`,
          JSON.stringify(images.slice(c * 500, (c + 1) * 500))
        )
      await write(
        "project-db.json",
        JSON.stringify({ ...def, name: nm, images: "__rona_sharded__", imageChunks: chunks })
      )
    },
    [projectId, count, name] as const
  )
}

test.describe.configure({ mode: "serial" })

for (const [profile, cfg] of Object.entries(PROFILES)) {
  test(`baseline ${profile}`, async ({ browser }) => {
    test.setTimeout(900_000)
    const result: Result = { cpuThrottle: cfg.cpu, network: cfg.slow4g ? "slow-4G" : "none" }

    // S1 cold load
    result.coldLoad = await coldLoad(
      () => browser.newContext({ viewport: { width: 1440, height: 900 } }),
      cfg.cpu,
      cfg.slow4g
    )

    const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } })
    const page = await ctx.newPage()
    const cdp = await ctx.newCDPSession(page)
    await cdp.send("Performance.enable")
    await page.goto(BASE)

    // S4 Develop slider drag on a real 12 MP JPEG (throttled)
    await createProject(page, "perf-dev")
    await importJpeg(page)
    await page.getByRole("gridcell").first().waitFor({ timeout: 120_000 })
    await page.getByRole("gridcell").first().dblclick()
    await throttle(cdp, cfg.cpu, false)
    result.sliderDrag = await sliderDrag(page, cdp)
    await throttle(cdp, 1, false)

    // S2/S5/S3: 10k catalog
    await page
      .getByRole("tab", { name: /library/i })
      .click()
      .catch(() => undefined)
    await page.goto(BASE)
    const before = await page.evaluate(async () => {
      const r = await navigator.storage.getDirectory()
      const n: string[] = []
      for await (const k of (r as never as { keys(): AsyncIterable<string> }).keys()) n.push(k)
      return n
    })
    await createProject(page, "perf-10k")
    const after = await page.evaluate(async () => {
      const r = await navigator.storage.getDirectory()
      const n: string[] = []
      for await (const k of (r as never as { keys(): AsyncIterable<string> }).keys()) n.push(k)
      return n
    })
    const projectId = after.find(k => !before.includes(k))!
    await page.waitForTimeout(1500) // NOSONAR: let the initial DB write land
    const t0 = Date.now()
    await writeBigDb(page, projectId, 10_000, "perf-10k")
    result.write10kDbMs = Date.now() - t0

    await page.goto(BASE)
    await throttle(cdp, cfg.cpu, false)
    await page.evaluate(() => {
      ;(window as never as { __open: Promise<number> }).__open = new Promise(res => {
        document.addEventListener(
          "click",
          () => {
            const t = performance.now()
            const mo = new MutationObserver(() => {
              if (document.querySelector('[role="grid"][aria-label="Photo grid"] > div')) {
                mo.disconnect()
                requestAnimationFrame(() => requestAnimationFrame(() => res(performance.now() - t)))
              }
            })
            mo.observe(document.body, { childList: true, subtree: true })
          },
          { once: true, capture: true }
        )
      })
    })
    await page.getByText("perf-10k").first().click()
    result.open10kToGridMs = Math.round(
      await page.evaluate(() => (window as never as { __open: Promise<number> }).__open)
    )
    await page.getByRole("grid", { name: "Photo grid" }).waitFor()

    // S3 grid scroll, 4 s programmatic scroll, frame times + DOM nodes + long tasks
    const scroll = await page.evaluate(async () => {
      const list = document.querySelector('[role="grid"][aria-label="Photo grid"]') as HTMLElement
      const sc = list.parentElement as HTMLElement
      const frames: number[] = []
      let maxNodes = 0,
        lt = 0,
        ltMs = 0
      new PerformanceObserver(l =>
        l.getEntries().forEach(e => {
          lt++
          ltMs += e.duration
        })
      ).observe({ type: "longtask", buffered: false })
      let last = performance.now()
      const t0 = last
      await new Promise<void>(res => {
        const tick = (t: number) => {
          frames.push(t - last)
          last = t
          sc.scrollTop += 150
          maxNodes = Math.max(maxNodes, list.querySelectorAll(":scope > div > div").length)
          if (t - t0 < 4000) requestAnimationFrame(tick)
          else res()
        }
        requestAnimationFrame(tick)
      })
      return { frames: frames.slice(2), maxNodes, lt, ltMs, total: list.getBoundingClientRect().height }
    })
    result.gridScroll = {
      images: 10_000,
      frames: scroll.frames.length,
      frameP50: Math.round(median(scroll.frames)),
      frameP95: Math.round(pct(scroll.frames, 0.95)),
      frameMax: Math.round(Math.max(...scroll.frames)),
      maxItemNodes: scroll.maxNodes,
      longTasks: scroll.lt,
      longTaskMs: Math.round(scroll.ltMs)
    }
    // S6 incremental save on the 10k catalog: rating one photo -> status "Saved" again (includes the autosave debounce).
    await page.getByRole("gridcell").first().click()
    await page.evaluate(() => {
      ;(window as never as { __save: Promise<number> }).__save = new Promise(res => {
        const t0 = performance.now()
        let sawSaving = false
        const mo = new MutationObserver(() => {
          const txt = document.querySelector('[role="status"]')?.textContent ?? ""
          if (/saving/i.test(txt)) sawSaving = true
          else if (sawSaving && /saved/i.test(txt)) {
            mo.disconnect()
            res(performance.now() - t0)
          }
        })
        mo.observe(document.body, { childList: true, subtree: true, characterData: true })
        setTimeout(() => {
          mo.disconnect()
          res(-1)
        }, 20000)
      })
    })
    await page.keyboard.press("Shift+3")
    result.incrementalSave10kMs = Math.round(
      await page.evaluate(() => (window as never as { __save: Promise<number> }).__save)
    )
    // Force a collection first: an unforced read swings 60–116 MB on the same build depending on GC timing.
    await cdp.send("HeapProfiler.enable")
    await cdp.send("HeapProfiler.collectGarbage")
    result.heapMB = Math.round(
      (await page.evaluate(
        () => (performance as never as { memory: { usedJSHeapSize: number } }).memory.usedJSHeapSize
      )) / 1e6
    )
    await ctx.close()

    // stash and write at the end of each profile (merge with the other profile's data)
    mkdirSync("perf", { recursive: true })
    let all: Record<string, unknown> = {}
    try {
      all = JSON.parse(readFileSync("perf/baseline.json", "utf8"))
    } catch {
      /* first run */
    }
    const dist = readdirSync("dist/assets")
      .filter(f => f.endsWith(".js"))
      .map(f => ({ f, gz: gzipSync(readFileSync(`dist/assets/${f}`)).length }))
    all.meta = {
      date: new Date().toISOString().slice(0, 10),
      browser: browser.version(),
      ...(await gpuMeta(browser)),
      build: "pnpm build (production, vite preview)",
      chunksGzipOver5KB: Object.fromEntries(dist.filter(d => d.gz > 5000).map(d => [d.f, d.gz]))
    }
    all[profile] = result
    writeFileSync("perf/baseline.json", JSON.stringify(all, null, 2) + "\n")
    expect(existsSync("perf/baseline.json")).toBe(true)
  })
}
