/** Shortcuts (SRS-CTL-017, SRS-A11-007, TC-072): single-key shortcuts can be turned off; a taken key cannot be rebound. */
import { test, expect, type Page } from "@playwright/test"
import { createProjectWithPhoto } from "../../../../../e2e/flows/helpers"

/**
 * Opens the Keyboard shortcuts dialog from the Help menu.
 * @param page - The page.
 */
async function openShortcuts(page: Page): Promise<void> {
  await page.getByRole("button", { name: "Help", exact: true }).click()
  await page.getByRole("menuitem", { name: "Keyboard shortcuts" }).click()
}

test("single-key shortcuts can be turned off in the Keyboard shortcuts dialog, and a key already in use is refused", async ({
  page
}) => {
  test.setTimeout(120_000)
  await createProjectWithPhoto(page, "keys")
  const photo = page.getByRole("gridcell").first()
  await photo.click()
  await page.keyboard.press("Shift+3")
  await expect(page.getByRole("gridcell", { name: /flow\.jpg, 3 stars/ })).toBeVisible()

  await openShortcuts(page)
  await page.getByRole("switch", { name: "Single-key shortcuts" }).click()
  await page.keyboard.press("Escape")
  await photo.click()
  await page.keyboard.press("Shift+4")
  await expect(page.getByRole("gridcell", { name: /flow\.jpg, 3 stars/ })).toBeVisible() // unchanged: Shift+4 did nothing
  await page.keyboard.press("Control+a") // chords stay on
  await expect(photo).toHaveAttribute("aria-selected", "true")

  await openShortcuts(page)
  await page.getByRole("switch", { name: "Single-key shortcuts" }).click()
  await page.keyboard.press("Escape")
  await photo.click()
  await page.keyboard.press("Shift+4")
  await expect(page.getByRole("gridcell", { name: /flow\.jpg, 4 stars/ })).toBeVisible()

  await openShortcuts(page)
  await page.getByRole("button", { name: "Rebind Flag as reject" }).click()
  await page.keyboard.press("p") // Pick already owns P
  await expect(page.getByRole("alert").filter({ hasText: "already belongs to" }).first()).toBeVisible()
})
