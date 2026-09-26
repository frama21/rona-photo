/**
 * UJ-01 first-edit flow on the running app: create project -> import a JPEG -> open in Develop -> move Exposure ->
 * regenerated thumbnail -> export. Exercises the offscreen renderers (thumbnail regeneration, export) that the
 * golden suite does not reach. Runs on SwiftShader like the golden project.
 */
import { test, expect, type Page } from "@playwright/test"

async function importJpeg(page: Page) {
  await page.waitForSelector('input[type="file"]', { state: "attached" })
  await page.evaluate(async () => {
    const c = new OffscreenCanvas(1200, 800)
    const ctx = c.getContext("2d")!
    const g = ctx.createLinearGradient(0, 0, 1200, 800)
    g.addColorStop(0, "#284")
    g.addColorStop(1, "#c93")
    ctx.fillStyle = g
    ctx.fillRect(0, 0, 1200, 800)
    const blob = await c.convertToBlob({ type: "image/jpeg", quality: 0.9 })
    const dt = new DataTransfer()
    dt.items.add(new File([blob], "flow.jpg", { type: "image/jpeg" }))
    const input = document.querySelector('input[type="file"]') as HTMLInputElement
    input.files = dt.files
    input.dispatchEvent(new Event("change", { bubbles: true }))
  })
  await page
    .getByRole("button", { name: /^Import( \d+)?/ })
    .last()
    .click()
}

test("create -> import -> edit -> thumbnail regenerates -> export downloads a JPEG", async ({ page }) => {
  test.setTimeout(120_000)
  const errors: string[] = []
  page.on("pageerror", e => errors.push(e.message))
  await page.goto("/")
  await page.getByRole("button", { name: /new project/i }).click()
  await page.getByRole("textbox").first().fill("flow")
  await page.getByRole("button", { name: "Create" }).click()
  await importJpeg(page)

  const photo = page.getByRole("gridcell").first()
  await photo.waitFor({ timeout: 60_000 })
  const thumbSrc = async () => photo.locator("img").first().getAttribute("src")
  await expect.poll(thumbSrc, { timeout: 30_000 }).toBeTruthy()
  const before = await thumbSrc()

  await photo.dblclick()
  const exposure = page.getByRole("slider", { name: "Exposure", exact: true })
  await exposure.waitFor({ timeout: 60_000 })
  // The live preview goes through RenderController: the canvas must show a real image that reacts to the slider.
  const canvasShot = () => page.locator('[aria-label="Image viewer"] canvas').first().screenshot()
  const untouched = await expect
    .poll(async () => (await canvasShot()).length, { timeout: 30_000 })
    .toBeGreaterThan(2000)
    .then(canvasShot)
  await exposure.focus()
  for (let i = 0; i < 20; i++) await page.keyboard.press("ArrowRight")
  await expect
    .poll(async () => !(await canvasShot()).equals(untouched), {
      timeout: 15_000,
      message: "canvas should change after the exposure edit"
    })
    .toBe(true)
  await expect(page.locator('[aria-label="Exposure"]').first()).toBeVisible()

  await page.getByRole("tab", { name: /library/i }).click()
  await expect
    .poll(thumbSrc, { timeout: 60_000, message: "thumbnail should regenerate after the edit" })
    .not.toBe(before)

  await page.getByRole("button", { name: "Export" }).click()
  const dialog = page.getByRole("dialog")
  await dialog.waitFor()
  // Folder pickers do not exist in headless Chromium: send the file to Downloads instead.
  await dialog.getByRole("combobox", { name: "Destination" }).click()
  await page.getByRole("option", { name: /download/i }).click()
  const download = page.waitForEvent("download", { timeout: 90_000 })
  await dialog
    .getByRole("button", { name: /^Export/ })
    .last()
    .click()
  const file = await download
  expect(file.suggestedFilename()).toMatch(/\.jpe?g$/i)
  expect(errors).toEqual([])
})

test("an edit is saved by the store-driven persistence and survives a reload", async ({ page }) => {
  test.setTimeout(120_000)
  await page.goto("/")
  await page.getByRole("button", { name: /new project/i }).click()
  await page.getByRole("textbox").first().fill("persist")
  await page.getByRole("button", { name: "Create" }).click()
  await importJpeg(page)
  const photo = page.getByRole("gridcell").first()
  await photo.waitFor({ timeout: 60_000 })
  await photo.dblclick()

  const exposure = page.getByRole("slider", { name: "Exposure", exact: true })
  await exposure.waitFor({ timeout: 60_000 })
  await exposure.focus()
  for (let i = 0; i < 10; i++) await page.keyboard.press("ArrowRight")
  const edited = await exposure.getAttribute("aria-valuenow")
  expect(Number(edited)).toBeGreaterThan(0)
  await expect(page.getByRole("status").filter({ hasText: /saved/i }).first()).toBeVisible({ timeout: 15_000 })

  // A refresh reopens the same project and photo (ADR-0020) — straight back into Develop.
  await page.reload()
  const slider = page.getByRole("slider", { name: "Exposure", exact: true })
  await slider.waitFor({ timeout: 60_000 })
  await expect.poll(() => slider.getAttribute("aria-valuenow")).toBe(edited)
  // The viewer's description counts edits from the saved settings, not the per-session history (B15 finding).
  await expect(page.getByText(/1 edit applied\./)).toBeAttached()
})
