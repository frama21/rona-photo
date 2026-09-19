/** Typed routes + history (SRS-ARC-011): Back/Forward between screens, Back closes an overlay first, reload is safe. */
import { test, expect } from "@playwright/test"
import { createProjectWithPhoto } from "./helpers"

test("Back/Forward move between Library and Develop; Back closes an overlay first", async ({ page }) => {
  test.setTimeout(120_000)
  await createProjectWithPhoto(page, "nav")
  await expect(page).toHaveURL(/#\/library$/)

  await page.getByRole("option").first().dblclick()
  await page.getByRole("application", { name: "Image viewer" }).waitFor({ timeout: 60_000 })
  await expect(page).toHaveURL(/#\/develop$/)

  // Overlay open: Back only dismisses it
  await page.getByRole("button", { name: "More actions" }).click()
  await page.getByRole("menuitem", { name: /settings/i }).click()
  await expect(page.getByRole("dialog")).toBeVisible()
  await page.goBack()
  await expect(page.getByRole("dialog")).toBeHidden()
  await expect(page.getByRole("application", { name: "Image viewer" })).toBeVisible()
  await expect(page).toHaveURL(/#\/develop$/)

  // No overlay: Back returns to the Library, Forward to Develop again
  await page.goBack()
  await expect(page.getByRole("listbox", { name: "Photo grid" })).toBeVisible()
  await expect(page).toHaveURL(/#\/library$/)
  await page.goForward()
  await expect(page.getByRole("application", { name: "Image viewer" })).toBeVisible({ timeout: 30_000 })
})

test("a stale deep link opens Welcome instead of an empty screen", async ({ page }) => {
  await page.goto("/#/develop")
  await expect(page.getByRole("button", { name: /new project/i })).toBeVisible()
  await expect(page).toHaveURL(/#\/$/)
})
