/** Shortcuts (SRS-CTL-017, SRS-A11-007, TC-072): single-key shortcuts can be turned off; a taken key cannot be rebound. */
import { test, expect } from "@playwright/test"
import { createProjectWithPhoto } from "./helpers"

test("single-key shortcuts can be turned off in Settings, and a key already in use is refused", async ({
  page
}) => {
  test.setTimeout(120_000)
  await createProjectWithPhoto(page, "keys")
  const photo = page.getByRole("gridcell").first()
  await photo.click()
  await page.keyboard.press("3")
  await expect(page.getByRole("gridcell", { name: /flow\.jpg, 3 stars/ })).toBeVisible()

  await page.getByRole("button", { name: "Settings", exact: true }).click()
  const settings = page.getByRole("dialog", { name: "Settings" })
  await settings.getByRole("button", { name: "Shortcuts", exact: true }).click()
  await settings.getByRole("switch", { name: "Single-key shortcuts" }).click()
  await page.keyboard.press("Escape")
  await photo.click()
  await page.keyboard.press("4")
  await expect(page.getByRole("gridcell", { name: /flow\.jpg, 3 stars/ })).toBeVisible() // unchanged: 4 did nothing
  await page.keyboard.press("Control+a") // chords stay on
  await expect(photo).toHaveAttribute("aria-selected", "true")

  await page.getByRole("button", { name: "Settings", exact: true }).click()
  await settings.getByRole("button", { name: "Shortcuts", exact: true }).click()
  await settings.getByRole("switch", { name: "Single-key shortcuts" }).click()
  await page.keyboard.press("Escape")
  await photo.click()
  await page.keyboard.press("4")
  await expect(page.getByRole("gridcell", { name: /flow\.jpg, 4 stars/ })).toBeVisible()

  await page.getByRole("button", { name: "Help" }).click()
  await page.getByRole("menuitem", { name: "Keyboard Shortcuts" }).click()
  await page.getByRole("button", { name: "Rebind Flag as Reject" }).click()
  await page.keyboard.press("p") // Pick already owns P
  await expect(page.getByRole("alert").filter({ hasText: "already belongs to" }).first()).toBeVisible()
})
