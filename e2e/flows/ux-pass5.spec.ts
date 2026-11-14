/** UX pass 5: Library Filters header and reset icon, Welcome drop zone, no "drag & drop" wording on touch devices. */
import { test, expect, type Page } from "@playwright/test"
import { createProjectWithPhoto } from "./helpers"

/**
 * Dispatches a window-level file drag + drop of one generated JPEG, as a desktop browser would.
 * @param page - The page.
 */
async function dropPhoto(page: Page): Promise<void> {
  await page.evaluate(async () => {
    const c = new OffscreenCanvas(800, 600)
    c.getContext("2d")!.fillRect(0, 0, 800, 600)
    const blob = await c.convertToBlob({ type: "image/jpeg" })
    const dt = new DataTransfer()
    dt.items.add(new File([blob], "dropped.jpg", { type: "image/jpeg" }))
    for (const type of ["dragenter", "dragover"])
      window.dispatchEvent(new DragEvent(type, { dataTransfer: dt, bubbles: true, cancelable: true }))
    await new Promise(r => setTimeout(r, 300))
    window.dispatchEvent(new DragEvent("drop", { dataTransfer: dt, bubbles: true, cancelable: true }))
  })
}

test("Welcome: dropping photos shows the overlay and starts a project with them", async ({ page }) => {
  test.setTimeout(120_000)
  await page.goto("/")
  await page.getByRole("button", { name: /new project/i }).waitFor()
  const drop = dropPhoto(page)
  await expect(page.getByText("Drop photos to start a project")).toBeVisible()
  await drop
  await expect(page.getByRole("gridcell")).toHaveCount(1, { timeout: 60_000 })
  await expect(page.getByRole("button", { name: "Project menu" })).toContainText("My Photos")
})

test("Library: the Filters title lines up with the other sections, and Reset is an icon shown only while filtering", async ({
  page
}) => {
  test.setTimeout(120_000)
  await createProjectWithPhoto(page, "filters")
  const sidebar = page.getByRole("complementary", { name: "Catalog sidebar" })
  const left = (name: string) =>
    sidebar
      .getByText(name, { exact: true })
      .first()
      .evaluate(e => e.getBoundingClientRect().left)
  expect(await left("Filters")).toBeCloseTo(await left("Catalog"), 0)

  const reset = sidebar.getByRole("button", { name: "Reset filters" })
  await expect(reset).toHaveCount(0)
  await sidebar.getByRole("switch", { name: "Hide rejected" }).click()
  await expect(reset).toBeVisible()
  expect(await reset.innerText()).toBe("") // an icon, no text
  await reset.click()
  await expect(reset).toHaveCount(0)
  await expect(sidebar.getByRole("switch", { name: "Hide rejected" })).not.toBeChecked()
})

test.describe("touch device", () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true })
  test("Import has no drag & drop wording or drop box", async ({ page }) => {
    test.setTimeout(120_000)
    await createProjectWithPhoto(page, "touch")
    await page.getByRole("button", { name: "Import photos" }).first().click()
    const dialog = page.getByRole("dialog", { name: "Import photos" })
    await expect(dialog.getByRole("button", { name: "Select from computer" })).toBeVisible()
    await expect(dialog.getByText("Drag & drop photos or folders here")).toBeHidden()
  })
})
