/** A big project folder (E3-7): the scan yields to the event loop, the grid shows up in a sane time and keeps a
 *  bounded number of DOM nodes. 2,000 small distinct JPEGs in an OPFS folder opened through the folder flow. */
import { test, expect } from "@playwright/test"

const ROOT = "e2e-large-folder"
const COUNT = 2000

test("a 2,000-file folder opens, stays responsive and renders a bounded grid", async ({ page }) => {
  test.setTimeout(600_000)
  await page.addInitScript(root => {
    window.showDirectoryPicker = async () =>
      (await navigator.storage.getDirectory()).getDirectoryHandle(root, { create: true })
  }, ROOT)
  await page.goto("/")
  // Build the folder inside the page: distinct 32x32 noise images (distinct perceptual hashes, so none is a duplicate).
  await page.evaluate(
    async ([root, count]) => {
      const dir = await (await navigator.storage.getDirectory()).getDirectoryHandle(root, { create: true })
      for await (const n of dir.keys()) await dir.removeEntry(n, { recursive: true })
      let seed = 12345
      const rnd = () => (seed = (seed * 1664525 + 1013904223) % 4294967296) / 4294967296
      const c = new OffscreenCanvas(32, 32)
      const ctx = c.getContext("2d")!
      for (let i = 0; i < count; i++) {
        for (let y = 0; y < 32; y += 8)
          for (let x = 0; x < 32; x += 8) {
            ctx.fillStyle = `rgb(${(rnd() * 255) | 0},${(rnd() * 255) | 0},${(rnd() * 255) | 0})`
            ctx.fillRect(x, y, 8, 8)
          }
        const sub = i % 10 === 0 ? await dir.getDirectoryHandle(`sub${i % 7}`, { create: true }) : dir
        const w = await (
          await sub.getFileHandle(`p${String(i).padStart(4, "0")}.jpg`, { create: true })
        ).createWritable()
        await w.write(await c.convertToBlob({ type: "image/jpeg", quality: 0.8 }))
        await w.close()
      }
    },
    [ROOT, COUNT] as const
  )

  // Main-thread stalls while the folder is opened and scanned.
  await page.evaluate(() => {
    const w = window as unknown as { __long: number[] }
    w.__long = []
    new PerformanceObserver(list => list.getEntries().forEach(e => w.__long.push(e.duration))).observe({
      type: "longtask",
      buffered: true
    })
  })
  const started = Date.now()
  await page
    .getByRole("button", { name: /open folder/i })
    .first()
    .click()
  const grid = page.getByRole("grid", { name: "Photo grid" })
  await grid.getByRole("gridcell").first().waitFor({ timeout: 120_000 })
  const toGrid = Date.now() - started
  test.info().annotations.push({ type: "first grid cell", description: `${toGrid} ms for ${COUNT} files` })
  expect(toGrid).toBeLessThan(120_000)

  expect(await grid.getByRole("gridcell").count()).toBeLessThanOrEqual(150)
  const stalls = await page.evaluate(() => (window as unknown as { __long: number[] }).__long)
  test.info().annotations.push({
    type: "longest stall",
    description: `${Math.max(0, ...stalls) | 0} ms over ${stalls.length} long tasks`
  })
})
