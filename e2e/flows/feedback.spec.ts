/**
 * Feedback and context (UX pass): a screen change names the tab and moves focus into the screen, an empty filter result
 * offers a way out, and an overlay that animates closed does not get stuck on screen.
 */
import { test, expect } from "@playwright/test"
import { createProjectWithPhoto } from "./helpers"

test("a screen change names the tab and moves focus into the new screen", async ({ page }) => {
  test.setTimeout(120_000)
  await createProjectWithPhoto(page, "ux-screen")
  await expect(page).toHaveTitle("Photo library — LUMEN")

  await page.getByRole("gridcell").first().dblclick()
  await page.getByRole("application", { name: "Image viewer" }).waitFor({ timeout: 60_000 })
  await expect(page).toHaveTitle("Develop — LUMEN")
  await expect(page.locator("#main-content")).toBeFocused()
})

test("no photo matches: Reset filters restores the grid and clears the search box", async ({ page }) => {
  test.setTimeout(120_000)
  await createProjectWithPhoto(page, "ux-empty")
  const search = page.locator("#navbar-search")
  await search.fill("zzz-no-such-photo")
  const main = page.locator("main")
  await expect(main.getByText("No photos match")).toBeVisible()

  await main.getByRole("button", { name: "Reset filters" }).click()
  await expect(page.getByRole("gridcell").first()).toBeVisible()
  await expect(search).toHaveValue("")
})

test("a closing dialog animates out and is removed", async ({ page }) => {
  test.setTimeout(120_000)
  await createProjectWithPhoto(page, "ux-dialog")
  await page.getByRole("button", { name: "Settings", exact: true }).click()
  await expect(page.getByRole("dialog")).toBeVisible()
  await page.keyboard.press("Escape")
  await expect(page.getByRole("dialog")).toBeHidden()
  await expect(page.getByRole("button", { name: "Settings", exact: true })).toBeFocused()
})
