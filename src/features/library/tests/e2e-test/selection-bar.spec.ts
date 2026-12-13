/** Selection bar (design guide): Library grid pill with Export / Copy edit / Remove; Develop's with Sync / Auto-sync after Ctrl+click in the filmstrip. */
import { test, expect, type Page } from "@playwright/test"
import { createProjectWithPhoto } from "../../../../../e2e/flows/helpers"

async function importAnother(page: Page, name: string) {
  await page.getByRole("button", { name: "Import photos" }).first().click()
  await page.waitForSelector('input[type="file"]', { state: "attached" })
  await page.evaluate(async fileName => {
    const c = new OffscreenCanvas(900, 600)
    const ctx = c.getContext("2d")!
    ctx.fillStyle = "#468"
    ctx.fillRect(0, 0, 900, 600)
    const blob = await c.convertToBlob({ type: "image/jpeg", quality: 0.9 })
    const dt = new DataTransfer()
    dt.items.add(new File([blob], fileName, { type: "image/jpeg" }))
    const input = document.querySelector('input[type="file"]') as HTMLInputElement
    input.files = dt.files
    input.dispatchEvent(new Event("change", { bubbles: true }))
  }, name)
  await page
    .getByRole("button", { name: /^Import( \\d+)?/ })
    .last()
    .click()
  await expect(page.getByRole("gridcell")).toHaveCount(2, { timeout: 60_000 })
}

test("Library: the selection bar floats over the grid; Develop: Ctrl+click in the filmstrip selects for Sync", async ({
  page
}) => {
  test.setTimeout(180_000)
  await page.setViewportSize({ width: 1280, height: 800 })
  await createProjectWithPhoto(page, "selbar")
  await importAnother(page, "second.jpg")

  const bar = page.getByRole("toolbar", { name: "Actions for the selection" })
  await page.getByRole("gridcell").first().click()
  await expect(bar).toBeVisible()
  await expect(bar.getByText("1 selected")).toBeVisible()
  await expect(bar.getByRole("button", { name: "Export", exact: true })).toHaveCount(0) // Export is the top bar's
  await expect(bar.getByRole("button", { name: "Copy Edit" })).toBeDisabled()
  await bar.getByRole("button", { name: "Clear selection" }).click()
  await expect(bar).toBeHidden()

  await page.getByRole("gridcell").first().dblclick()
  const strip = page.getByRole("listbox", { name: "Filmstrip" })
  await expect(strip.getByRole("option")).toHaveCount(2)
  await strip
    .getByRole("option")
    .nth(1)
    .click({ modifiers: ["Control"] })
  await expect(bar.getByText("2 selected")).toBeVisible()
  await expect(bar.getByRole("button", { name: "Sync…" })).toBeVisible()
  await expect(bar.getByRole("button", { name: "Auto sync" })).toBeVisible()
  await page.screenshot({ path: "/tmp/claude-1000/rona-audit/rona-selbar-dev-1280.png" })
})
