/** XMP read-back at import (SRS-FTR-001/003/004, TC-129): a camera-raw .xmp beside the photo is applied by default,
 *  becomes one history entry "Imported from XMP", and the checkbox turns it off. */
import { test, expect, type Page } from "@playwright/test"
import { readFileSync } from "node:fs"

const XMP = readFileSync("src/test/fixtures/xmp/lr-classic-basic.xmp", "utf8")

async function importWithSidecar(page: Page, name: string, readSidecars: boolean) {
  await page.goto("/")
  await page.getByRole("button", { name: /new project/i }).click()
  await page.getByRole("textbox").first().fill(name)
  await page.getByRole("button", { name: "Create" }).click()
  await page.waitForSelector('input[type="file"]', { state: "attached" })
  if (!readSidecars) await page.getByRole("checkbox", { name: /Read edits from/ }).uncheck()
  await page.evaluate(async xmp => {
    const c = new OffscreenCanvas(1200, 800)
    const ctx = c.getContext("2d")!
    ctx.fillStyle = "#c93"
    ctx.fillRect(0, 0, 1200, 800)
    const blob = await c.convertToBlob({ type: "image/jpeg", quality: 0.9 })
    const dt = new DataTransfer()
    dt.items.add(new File([blob], "side.jpg", { type: "image/jpeg" }))
    dt.items.add(new File([xmp], "side.xmp", { type: "application/rdf+xml" }))
    const input = document.querySelector('input[type="file"]') as HTMLInputElement
    input.files = dt.files
    input.dispatchEvent(new Event("change", { bubbles: true }))
  }, XMP)
  await page
    .getByRole("button", { name: /^Import( \d+)?/ })
    .last()
    .click()
  const photo = page.getByRole("gridcell").first()
  await photo.waitFor({ timeout: 60_000 })
  await photo.dblclick()
  await page.getByRole("slider", { name: "Exposure", exact: true }).waitFor({ timeout: 60_000 })
}

test("the .xmp is applied by default: values, rating, and one 'Imported from XMP' history entry", async ({
  page
}) => {
  test.setTimeout(120_000)
  await importWithSidecar(page, "xmp-on", true)
  await expect(page.getByRole("slider", { name: "Exposure", exact: true })).toHaveAttribute(
    "aria-valuenow",
    "0.85"
  )
  await page.getByRole("tab", { name: "History" }).click() // the left panel opens on Info
  await expect(page.getByRole("button", { name: "Imported from XMP" })).toHaveCount(1)
  await page.getByRole("tab", { name: /library/i }).click()
  await expect(page.getByRole("gridcell", { name: /side\.jpg, 4 stars, Blue label/ })).toBeVisible()
})

test("with the checkbox off the .xmp is ignored", async ({ page }) => {
  test.setTimeout(120_000)
  await importWithSidecar(page, "xmp-off", false)
  await expect(page.getByRole("slider", { name: "Exposure", exact: true })).toHaveAttribute("aria-valuenow", "0")
  await expect(page.getByRole("button", { name: "Imported from XMP" })).toHaveCount(0)
})
