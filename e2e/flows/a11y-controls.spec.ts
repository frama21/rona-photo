/** Domain controls (WP-2.5): photos are named with their rating. (The tool rail is not mounted until WP-2.6.) */
import { test, expect } from "@playwright/test"
import { createProjectWithPhoto } from "./helpers"

test("a rated photo is named with its rating in the grid and the filmstrip", async ({ page }) => {
  test.setTimeout(120_000)
  await createProjectWithPhoto(page, "rated")
  const photo = page.getByRole("gridcell").first()
  await photo.click()
  await page.keyboard.press("Shift+3")
  await expect(page.getByRole("gridcell", { name: /flow\.jpg, 3 stars/ })).toBeVisible()
  await photo.dblclick()
  await page.getByRole("application", { name: "Image viewer" }).waitFor({ timeout: 60_000 })
  await expect(
    page.getByRole("listbox", { name: "Filmstrip" }).getByRole("option", { name: /flow\.jpg, 3 stars/ })
  ).toBeVisible()
})

test("touch gestures have visible alternatives: zoom, previous/next photo, and a rating menu button (SRS-CTL-015)", async ({
  page
}) => {
  test.setTimeout(120_000)
  await createProjectWithPhoto(page, "alternatives")
  // Import has a menu entry, so it never depends on dropping files onto the window
  await page.getByRole("button", { name: "Project menu" }).click()
  await expect(page.getByRole("menuitem", { name: /Import/ })).toBeVisible()
  await page.keyboard.press("Escape")
  await page.getByRole("gridcell").first().dblclick()
  const viewer = page.getByRole("application", { name: "Image viewer" })
  await viewer.waitFor({ timeout: 60_000 })
  for (const name of ["Zoom in", "Zoom out", "Fit to screen", "Previous photo", "Next photo"])
    await expect(viewer.getByRole("button", { name })).toBeVisible()

  await viewer.getByRole("button", { name: "Rate, label and flag" }).click()
  const menu = page.getByRole("group", { name: "Quick rating" })
  await expect(menu).toBeVisible()
  await menu.getByRole("button", { name: "Rate 3 stars" }).click()
  await expect(
    page.getByRole("listbox", { name: "Filmstrip" }).getByRole("option", { name: /3 stars/ })
  ).toBeVisible()
  await page.keyboard.press("Escape")
  await expect(menu).toBeHidden()
})
