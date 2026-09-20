/** Overlay behaviour on Base UI (WP-2.3): keyboard context menu, menu close, tooltip. */
import { test, expect } from "@playwright/test"
import { createProjectWithPhoto } from "./helpers"

test("a photo's context menu opens from the keyboard and closes on Escape", async ({ page }) => {
  test.setTimeout(120_000)
  await createProjectWithPhoto(page, "overlays")
  const photo = page.getByRole("gridcell").first()
  await photo.focus()
  await page.keyboard.press("Shift+F10")
  await expect(page.getByRole("menuitem", { name: "Rating" })).toBeVisible()
  await page.keyboard.press("Escape")
  await expect(page.getByRole("menuitem", { name: "Rating" })).toBeHidden()
})

test("the Project menu opens, an item opens Settings, Escape closes it; icon buttons show a tooltip on hover", async ({
  page
}) => {
  test.setTimeout(120_000)
  await createProjectWithPhoto(page, "overlays2")
  await page.getByRole("button", { name: "Project menu" }).click()
  await expect(page.getByRole("menuitem", { name: "Close Project" })).toBeVisible()
  await page.keyboard.press("Escape")
  await page.getByRole("button", { name: "Settings", exact: true }).click()
  await expect(page.getByRole("dialog", { name: "Settings" })).toBeVisible()
  await page.keyboard.press("Escape")
  await expect(page.getByRole("dialog", { name: "Settings" })).toBeHidden()
  await page.getByRole("button", { name: /Collapse sidebar/ }).hover()
  await expect(page.getByRole("tooltip").filter({ hasText: "Collapse sidebar" })).toBeVisible()
})
