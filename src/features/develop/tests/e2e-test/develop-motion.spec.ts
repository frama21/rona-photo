/**
 * Develop (UX pass 3): the left tabs and the right panel fade their content in when it changes, and moving to another
 * photo never shows the image stretched (the canvas keeps the photo's aspect on every frame).
 */
import { test, expect, type Page } from "@playwright/test"

/** Resolves once no finite animation or transition is running (a scroll-driven one never settles, so it is skipped). */
const settle = (page: Page) =>
  page.waitForFunction(async () => {
    await new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r))) // let a just-started animation begin
    return document
      .getAnimations()
      .every(
        a =>
          a.timeline !== document.timeline ||
          a.effect?.getComputedTiming().iterations === Infinity ||
          a.playState !== "running"
      )
  })

/**
 * Imports non-square generated JPEGs (the demo photos are square, which hides aspect bugs).
 * @param page - The page.
 * @param sizes - Width/height of each photo, in import order.
 */
async function projectWithPhotos(page: Page, sizes: Array<[number, number]>): Promise<void> {
  await page.goto("/")
  await page.getByRole("button", { name: /new project/i }).click()
  await page.getByRole("textbox").first().fill("dev-motion")
  await page.getByRole("button", { name: "Create" }).click()
  await page.waitForSelector('input[type="file"]', { state: "attached" })
  await page.evaluate(async list => {
    const dt = new DataTransfer()
    for (const [i, [w, h]] of list.entries()) {
      const c = new OffscreenCanvas(w, h)
      const ctx = c.getContext("2d")!
      const g = ctx.createLinearGradient(0, 0, w, h)
      g.addColorStop(0, "#c33")
      g.addColorStop(1, "#36c")
      ctx.fillStyle = g
      ctx.fillRect(0, 0, w, h)
      const blob = await c.convertToBlob({ type: "image/jpeg", quality: 0.9 })
      dt.items.add(new File([blob], `p${i}-${w}x${h}.jpg`, { type: "image/jpeg" }))
    }
    const input = document.querySelector('input[type="file"]') as HTMLInputElement
    input.files = dt.files
    input.dispatchEvent(new Event("change", { bubbles: true }))
  }, sizes)
  await page
    .getByRole("button", { name: /^Import( \d+)?/ })
    .last()
    .click()
  await expect(page.getByRole("gridcell")).toHaveCount(sizes.length, { timeout: 60_000 })
}

test("moving to another photo never shows it stretched", async ({ page }) => {
  test.setTimeout(180_000)
  await projectWithPhotos(page, [
    [1200, 800],
    [600, 900],
    [1000, 1000]
  ])
  await page.getByRole("gridcell").first().dblclick()
  await page.getByRole("application", { name: "Image viewer" }).waitFor({ timeout: 60_000 })
  await settle(page)

  for (let step = 0; step < 2; step++) {
    // Sample every frame for ~1.5 s after the arrow key: the canvas box must have the aspect of its own buffer.
    const worst = page.evaluate(
      () =>
        new Promise<{ frames: number; worst: number }>(resolve => {
          let frames = 0
          let worst = 0
          const end = performance.now() + 1500
          const tick = () => {
            const c = document.querySelector<HTMLCanvasElement>('[role="application"] canvas')
            const r = c?.getBoundingClientRect()
            if (c && r && r.width > 4 && r.height > 4 && c.width > 4) {
              worst = Math.max(worst, Math.abs(r.width / r.height / (c.width / c.height) - 1))
              frames++
            }
            if (performance.now() < end) requestAnimationFrame(tick)
            else resolve({ frames, worst })
          }
          requestAnimationFrame(tick)
        })
    )
    await page.keyboard.press("ArrowRight")
    const { frames, worst: w } = await worst
    expect(frames).toBeGreaterThan(5)
    expect(w).toBeLessThan(0.03)
  }
})

test("changing the left tab and the right panel's tool animates the new content in", async ({ page }) => {
  test.setTimeout(120_000)
  await projectWithPhotos(page, [[1200, 800]])
  await page.getByRole("gridcell").first().dblclick()
  await page.getByRole("application", { name: "Image viewer" }).waitFor({ timeout: 60_000 })
  await settle(page)

  /**
   * Counts the animations running on the content of a region right now.
   * @param selector - The region.
   * @returns The count.
   */
  const running = (selector: string) =>
    page.evaluate(
      sel =>
        document
          .querySelector(sel)!
          .getAnimations({ subtree: true })
          .filter(a => a.playState === "running").length,
      selector
    )

  await settle(page)
  const historyTab = page.getByRole("tab", { name: "History" })
  await historyTab.click()
  // The content rises in, and the pill slides (a running transition inside the tab list).
  expect(await running('[role="tabpanel"]:not([hidden])')).toBeGreaterThan(0)
  expect(
    await historyTab.evaluate(
      el => el.parentElement!.getAnimations({ subtree: true }).filter(a => a.playState === "running").length
    )
  ).toBeGreaterThan(0)

  await settle(page)
  await page.getByRole("button", { name: /crop/i }).first().click()
  expect(await running('aside[aria-label="Adjustments"]')).toBeGreaterThan(0)
  // The highlight under the tool rail slides to the pressed tool.
  expect(await running('[role="toolbar"]')).toBeGreaterThan(0)
})

test("switching tabs or tools never grows a panel's scrollable area (no scrollbar flash)", async ({ page }) => {
  test.setTimeout(120_000)
  await projectWithPhotos(page, [[1200, 800]])
  await page.getByRole("gridcell").first().dblclick()
  await page.getByRole("application", { name: "Image viewer" }).waitFor({ timeout: 60_000 })
  await settle(page)

  /**
   * Samples every frame for 600 ms: the overflow (scrollHeight - clientHeight) of each scrolling element in a region.
   * @param region - Selector of the region.
   * @returns Per element: the highest overflow seen and the value once settled.
   */
  const watch = (region: string) =>
    page.evaluate(
      sel =>
        new Promise<Array<{ peak: number; settled: number }>>(resolve => {
          const els = [document.querySelector(sel)!, ...document.querySelectorAll(`${sel} *`)].filter(el =>
            /auto|scroll/.test(getComputedStyle(el).overflowY)
          )
          const peaks = els.map(() => 0)
          let end = 0
          const tick = () => {
            // Frames before the click (`__go`) show the previous tab, not the one being animated in.
            if (!(window as unknown as { __go?: number }).__go) return requestAnimationFrame(tick)
            end ||= performance.now() + 600
            els.forEach((el, i) => (peaks[i] = Math.max(peaks[i], el.scrollHeight - el.clientHeight)))
            if (performance.now() < end) requestAnimationFrame(tick)
            else resolve(els.map((el, i) => ({ peak: peaks[i], settled: el.scrollHeight - el.clientHeight })))
          }
          requestAnimationFrame(tick)
        }),
      region
    )

  const left = 'aside[aria-label*="Navigator"]'
  for (const name of ["History", "Sets", "Snapshots", "Info"]) {
    await page.evaluate(() => ((window as unknown as { __go?: number }).__go = 0))
    const sampled = watch(left)
    await page.getByRole("tab", { name }).click()
    await page.evaluate(() => ((window as unknown as { __go?: number }).__go = 1))
    for (const { peak, settled } of await sampled) expect(peak).toBeLessThanOrEqual(Math.max(settled, 0) + 0.5)
  }
  const right = 'aside[aria-label="Adjustments"]'
  for (const tool of [/crop/i, /edit/i]) {
    await page.evaluate(() => ((window as unknown as { __go?: number }).__go = 0))
    const sampled = watch(right)
    await page.getByRole("button", { name: tool }).first().click()
    await page.evaluate(() => ((window as unknown as { __go?: number }).__go = 1))
    for (const { peak, settled } of await sampled) expect(peak).toBeLessThanOrEqual(Math.max(settled, 0) + 0.5)
  }
})
