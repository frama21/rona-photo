import type { Page } from "@playwright/test"

/** New OPFS project with one generated JPEG imported; resolves when the photo is in the grid. */
export async function createProjectWithPhoto(page: Page, name: string): Promise<void> {
  await page.goto("/")
  await page.getByRole("button", { name: /new project/i }).click()
  await page.getByRole("textbox").first().fill(name)
  await page.getByRole("button", { name: "Create" }).click()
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
  await page.getByRole("gridcell").first().waitFor({ timeout: 60_000 })
  // The new photo is written to the project right away; a reload before that write lands (the status bar still says
  // "Saving") would reopen the project without it. Give the write a moment to start, then wait for it to land.
  await page.waitForTimeout(300)
  // The mobile layout has no status bar to read "Saved" from: there the immediate save just gets a moment to land.
  const saved = await page
    .getByText("Saved", { exact: true })
    .locator("visible=true")
    .first()
    .waitFor({ timeout: page.viewportSize()!.width < 1024 ? 1_500 : 15_000 })
    .then(
      () => true,
      () => false
    )
  if (!saved) await page.waitForTimeout(1_000)
}
