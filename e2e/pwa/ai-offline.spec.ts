/**
 * AI works offline after first use (SRS-PWA-001, ADR-0058), on the production build with its service worker: Auto once
 * online on the very first visit, then offline, reload, and Auto again on the same picture.
 *
 * Auto falls back to the histogram estimate in silence when the model cannot run, so "a slider moved" proves nothing.
 * The offline run must give the online run's values, and those must differ from the estimate alone.
 */
import { test, expect, type Page } from "@playwright/test"

test.use({ baseURL: `http://localhost:${process.env.E2E_PORT ?? 4174}`, serviceWorkers: "allow" })

const SLIDERS = ["Exposure", "Contrast", "Highlights", "Shadows", "Whites", "Blacks"]

/** A new project with one photo (the same bytes every time), open in Develop. */
async function openPhoto(page: Page, project: string): Promise<void> {
  await page.getByRole("button", { name: /new project/i }).click()
  await page.getByRole("textbox").first().fill(project)
  await page.getByRole("button", { name: "Create" }).click()
  await page.waitForSelector('input[type="file"]', { state: "attached" })
  await page.evaluate(async () => {
    const c = new OffscreenCanvas(800, 600)
    const ctx = c.getContext("2d")!
    const g = ctx.createLinearGradient(0, 0, 800, 600)
    g.addColorStop(0, "#021")
    g.addColorStop(1, "#764")
    ctx.fillStyle = g
    ctx.fillRect(0, 0, 800, 600)
    const blob = await c.convertToBlob({ type: "image/jpeg", quality: 0.9 })
    const dt = new DataTransfer()
    dt.items.add(new File([blob], "ai-offline.jpg", { type: "image/jpeg" }))
    const input = document.querySelector('input[type="file"]') as HTMLInputElement
    input.files = dt.files
    input.dispatchEvent(new Event("change", { bubbles: true }))
  })
  await page
    .getByRole("button", { name: /^Import( \d+)?/ })
    .last()
    .click()
  const photo = page.getByRole("gridcell").first()
  await photo.waitFor({ timeout: 60_000 })
  await photo.dblclick()
  await page.getByRole("slider", { name: "Exposure", exact: true }).waitFor({ timeout: 60_000 })
}

/** The Light sliders' values. */
const values = (page: Page): Promise<number[]> =>
  Promise.all(
    SLIDERS.map(name =>
      page
        .getByRole("slider", { name, exact: true })
        .evaluate(el => Number(el.getAttribute("aria-valuenow") ?? (el as HTMLInputElement).value))
    )
  )

/** Clicks Auto on an unedited photo and returns its values, once its history step is recorded (it has finished). */
async function auto(page: Page): Promise<number[]> {
  expect(await values(page)).toEqual(SLIDERS.map(() => 0))
  const undo = page.getByRole("button", { name: "Undo", exact: true })
  await page.getByRole("button", { name: "Auto", exact: true }).click()
  await expect(undo).toBeEnabled({ timeout: 60_000 })
  return values(page)
}

test("Auto Enhance used once online works offline after a reload", async ({ page, context }) => {
  test.setTimeout(300_000)
  const failed: string[] = []
  const errors: string[] = []
  page.on("pageerror", e => errors.push(e.message))

  await page.goto("/")
  await page.evaluate(() => navigator.serviceWorker.ready) // the app is installed; no reload, this is the first visit
  await openPhoto(page, "online")
  const online = await auto(page)

  await context.setOffline(true)
  // The offline switch must reach the service worker's own fetches, or this test proves nothing.
  await page.reload()
  await page.waitForFunction(() => !!navigator.serviceWorker.controller)
  expect(
    await page.evaluate(() =>
      fetch("/not-cached.wasm").then(
        () => "reached the server",
        () => "offline"
      )
    )
  ).toBe("offline")

  context.on("requestfailed", r => {
    if (!r.url().endsWith("/not-cached.wasm")) failed.push(`${r.method()} ${r.url()} ${r.failure()?.errorText}`)
  })
  await page.goto("/")
  await openPhoto(page, "offline")
  const offline = await auto(page)

  expect(failed).toEqual([])
  expect(errors).toEqual([])
  expect(offline, "the model ran offline: same picture, same values").toEqual(online)

  // Without the model, Auto gives the histogram estimate alone, which must not be what was compared above.
  await page.evaluate(() => caches.delete("rona-models"))
  await page.keyboard.press("Control+z")
  await expect.poll(() => values(page)).toEqual(SLIDERS.map(() => 0))
  expect(await auto(page), "the values above came from the model").not.toEqual(offline)
})
