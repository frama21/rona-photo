/** Settings dialog (UID §14.4): every section renders and the preferences it owns take effect. */
import { test, expect } from "@playwright/test"

test("settings sections render and preferences apply", async ({ page }) => {
  await page.goto("/")
  await page.getByRole("button", { name: "Settings" }).first().click()
  const dialog = page.getByRole("dialog", { name: "Settings" })
  const section = (name: string) =>
    dialog.getByRole("navigation", { name: "Settings sections" }).getByRole("button", { name })

  // Appearance: theme + accent + density reach the document
  await section("Appearance").click()
  await dialog.getByRole("button", { name: "Light theme" }).click()
  await expect(page.locator("html")).not.toHaveClass(/dark/)
  await dialog.getByRole("button", { name: "Dark theme" }).click()
  await expect(page.locator("html")).toHaveClass(/dark/)
  await dialog.getByRole("radio", { name: "Rose" }).click()
  await expect(page.locator("html")).toHaveAttribute("data-accent", "rose")
  await dialog.getByRole("button", { name: "Compact" }).click()
  await expect(dialog.getByRole("button", { name: "Compact" })).toHaveAttribute("aria-pressed", "true")

  // Performance: dev block exists only in dev builds; GPU backend choice is offered
  await section("Performance").click()
  await expect(dialog.getByText("Developer")).toBeVisible()
  await expect(dialog.getByText(/GPU/i).first()).toBeVisible()

  // Shortcuts, Storage, About
  await section("Shortcuts").click()
  await expect(dialog.getByText(/shortcut/i).first()).toBeVisible()
  await section("Storage").click()
  await expect(dialog.getByText(/Storage backend|Database format|Recent/i).first()).toBeVisible()
  await section("About").click()
  await expect(dialog.getByText("LUMEN").first()).toBeVisible()

  // Deep link state survives a reload: theme choice persisted
  await page.keyboard.press("Escape")
  await page.reload()
  await expect(page.locator("html")).toHaveAttribute("data-accent", "rose")
})
