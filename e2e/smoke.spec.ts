/** Baseline smoke (repaired in WP-1.8, audit F-13): Welcome renders, and creating a project reaches the Library. */
import { test, expect } from "@playwright/test"

test.describe("LUMEN smoke", () => {
  test("welcome screen renders", async ({ page }) => {
    await page.goto("/")
    await expect(page.getByText("LUMEN", { exact: false }).first()).toBeVisible()
    await expect(page.getByRole("button", { name: /new project/i })).toBeVisible()
  })

  test("creates an OPFS project and reaches the library", async ({ page }) => {
    await page.goto("/")
    await page.getByRole("button", { name: /new project/i }).click()
    await page.getByRole("textbox").first().fill("smoke")
    await page.getByRole("button", { name: "Create" }).click()
    await expect(page.getByText("Import photos to get started")).toBeVisible({ timeout: 15_000 })
    await expect(page).toHaveURL(/\/p\/[^/]+\/library$/)
  })
})
