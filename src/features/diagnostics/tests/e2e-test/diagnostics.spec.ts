/**
 * "Copy diagnostics" (SRS-FTR-040/041, TC-134): reachable from the Help menu on Welcome and Library, shown for
 * review, and copied to the clipboard only on request — never automatically.
 */
import { test, expect, type Page } from "@playwright/test"
import { createProjectWithPhoto } from "../../../../../e2e/flows/helpers"

test.use({ permissions: ["clipboard-read", "clipboard-write"] })

async function openDiagnostics(page: Page) {
  // Settings > About holds Copy diagnostic info (design guide SettingsDialog, RONA 2026-12-14).
  await page.getByRole("button", { name: "Settings", exact: true }).click()
  await page.getByRole("button", { name: "Copy diagnostic info" }).click()
  return page.getByRole("dialog", { name: "Copy diagnostics" })
}

test("Welcome: shows a bundle for review and copies only when Copy is pressed", async ({ page }) => {
  await page.goto("/")
  const dialog = await openDiagnostics(page)
  await expect(dialog).toBeVisible()
  await expect(dialog).toContainText("RONA")
  await expect(dialog).toContainText("User agent:")
  await expect(dialog).toContainText("Locale:")

  // nothing is on the clipboard until the button is pressed
  const before = await page.evaluate(() => navigator.clipboard.readText().catch(() => ""))
  expect(before).not.toContain("RONA")

  await dialog.getByRole("button", { name: "Copy" }).click()
  await expect(dialog.getByRole("button", { name: "Copied" })).toBeVisible()
  const copied = await page.evaluate(() => navigator.clipboard.readText())
  expect(copied).toContain("RONA")

  await page.keyboard.press("Escape")
  await expect(dialog).toBeHidden()
})

test("Library: reachable the same way, from the shared top bar", async ({ page }) => {
  test.setTimeout(60_000)
  await createProjectWithPhoto(page, "diagnostics")
  const dialog = await openDiagnostics(page)
  await expect(dialog).toContainText("RONA")
  await dialog.getByRole("button", { name: "Copy" }).click()
  await expect(dialog.getByRole("button", { name: "Copied" })).toBeVisible()
})

test("Settings ▸ About: its Copy diagnostic info button opens the same review dialog", async ({ page }) => {
  await page.goto("/")
  await page.getByRole("button", { name: "Settings", exact: true }).click()
  await page.getByRole("button", { name: "Copy diagnostic info" }).click()
  const dialog = page.getByRole("dialog", { name: "Copy diagnostics" })
  await expect(dialog).toContainText("User agent:")
})
