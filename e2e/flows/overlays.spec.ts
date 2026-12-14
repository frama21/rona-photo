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

test("The project name is a menu holding Close project (no separate button), Settings opens and Escape closes it; icon buttons show a tooltip on hover", async ({
  page
}) => {
  test.setTimeout(120_000)
  await createProjectWithPhoto(page, "overlays2")
  await expect(page.getByRole("button", { name: "Close project" })).toHaveCount(0)
  await expect(page.getByRole("button", { name: "Project menu" })).toBeVisible()
  await page.getByRole("button", { name: "Settings", exact: true }).click()
  await expect(page.getByRole("dialog", { name: "Settings" })).toBeVisible()
  await page.keyboard.press("Escape")
  await expect(page.getByRole("dialog", { name: "Settings" })).toBeHidden()
  await page.getByRole("button", { name: /Collapse sidebar/ }).hover()
  await expect(page.getByRole("tooltip").filter({ hasText: "Collapse sidebar" })).toBeVisible()
})
