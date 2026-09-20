/** Domain controls (WP-2.5): photos are named with their rating. (The tool rail is not mounted until WP-2.6.) */
import { test, expect } from "@playwright/test"
import { createProjectWithPhoto } from "./helpers"

test("a rated photo is named with its rating in the grid and the filmstrip", async ({ page }) => {
  test.setTimeout(120_000)
  await createProjectWithPhoto(page, "rated")
  const photo = page.getByRole("option").first()
  await photo.click()
  await page.keyboard.press("3")
  await expect(page.getByRole("option", { name: /flow\.jpg, 3 stars/ })).toBeVisible()
  await photo.dblclick()
  await page.getByRole("application", { name: "Image viewer" }).waitFor({ timeout: 60_000 })
  await expect(
    page.getByRole("listbox", { name: "Filmstrip" }).getByRole("option", { name: /flow\.jpg, 3 stars/ })
  ).toBeVisible()
})
