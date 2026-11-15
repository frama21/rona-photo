/**
 * "Copy diagnostic info" (SRS-FTR-040/041, TC-134): Settings > About, on request only — never automatically.
 * The Help menu carries just "Keyboard shortcuts" and "About RONA".
 */
import { test, expect } from "@playwright/test"
import { createProjectWithPhoto } from "./helpers"

test.use({ permissions: ["clipboard-read", "clipboard-write"] })

test("Welcome: Help has two items; About copies the bundle only when the button is pressed", async ({ page }) => {
  await page.goto("/")
  await page.getByRole("button", { name: "Help" }).click()
  await expect(page.getByRole("menuitem")).toHaveText([/Keyboard shortcuts/, /About RONA/])
  await page.getByRole("menuitem", { name: "About RONA" }).click()

  const dialog = page.getByRole("dialog", { name: "Settings" })
  const before = await page.evaluate(() => navigator.clipboard.readText().catch(() => ""))
  expect(before).not.toContain("User agent:")

  await dialog.getByRole("button", { name: "Copy diagnostic info" }).click()
  await expect(page.getByText("Diagnostic info copied")).toBeVisible()
  const copied = await page.evaluate(() => navigator.clipboard.readText())
  expect(copied).toContain("RONA")
  expect(copied).toContain("User agent:")
  expect(copied).toContain("Locale:")
})

test("Library: the same button, from Settings > About", async ({ page }) => {
  test.setTimeout(60_000)
  await createProjectWithPhoto(page, "diagnostics")
  await page.getByRole("button", { name: "Settings", exact: true }).click()
  await page
    .getByRole("dialog", { name: "Settings" })
    .getByRole("button", { name: "Copy diagnostic info" })
    .click()
  await expect(page.getByText("Diagnostic info copied")).toBeVisible()
})
