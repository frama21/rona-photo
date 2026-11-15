/** Preset Sync is a modal module (ADR-0020): the Develop filmstrip opens it with `openModal`, Escape closes it. */
import { test, expect, type Page } from "@playwright/test"

/**
 * Creates an OPFS project with two generated JPEGs.
 * @param page - The page.
 */
async function projectWithTwoPhotos(page: Page): Promise<void> {
  await page.goto("/")
  await page.getByRole("button", { name: /new project/i }).click()
  await page.getByRole("textbox").first().fill("sync")
  await page.getByRole("button", { name: "Create" }).click()
  await page.waitForSelector('input[type="file"]', { state: "attached" })
  await page.evaluate(async () => {
    const dt = new DataTransfer()
    for (const [i, color] of ["#284", "#c93"].entries()) {
      const c = new OffscreenCanvas(600, 400)
      const ctx = c.getContext("2d")!
      ctx.fillStyle = color
      ctx.fillRect(0, 0, 600, 400)
      const blob = await c.convertToBlob({ type: "image/jpeg", quality: 0.9 })
      dt.items.add(new File([blob], `sync-${i}.jpg`, { type: "image/jpeg" }))
    }
    const input = document.querySelector('input[type="file"]') as HTMLInputElement
    input.files = dt.files
    input.dispatchEvent(new Event("change", { bubbles: true }))
  })
  await page
    .getByRole("button", { name: /^Import( \d+)?/ })
    .last()
    .click()
  await expect(page.getByRole("gridcell")).toHaveCount(2, { timeout: 60_000 })
}

test("the filmstrip's Sync button opens the Sync settings modal; Escape closes it", async ({ page }) => {
  test.setTimeout(120_000)
  await projectWithTwoPhotos(page)
  // Select both in the Library, then open Develop with D (a double-click would select just one).
  await page.getByRole("gridcell").first().click()
  await page.keyboard.press("ControlOrMeta+a")
  await page.keyboard.press("d")
  await page.getByRole("application", { name: "Image viewer" }).waitFor({ timeout: 60_000 })

  await page.getByRole("button", { name: "Sync…" }).first().click()
  const dialog = page.getByRole("dialog", { name: "Sync settings" })
  await expect(dialog).toBeVisible()
  await page.keyboard.press("Escape")
  await expect(dialog).toBeHidden()
})
