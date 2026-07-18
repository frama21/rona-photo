import { test, expect } from "@playwright/test"

test.describe("LUMEN smoke", () => {
  test("welcome screen renders and is installable-ready", async ({ page }) => {
    await page.goto("/")
    await expect(page.getByText("LUMEN", { exact: false }).first()).toBeVisible()
    await expect(page.getByRole("button", { name: /new project|import photos/i })).toBeVisible()
    // manifest present
    const manifest = page.locator('link[rel="manifest"]')
    await expect(manifest).toHaveCount(1)
  })

  test("creates an OPFS project and reaches the library", async ({ page }) => {
    await page.goto("/")
    await page.getByRole("button", { name: /new project|import photos/i }).click()
    // Library chrome should appear (navbar mode switcher)
    await expect(
      page
        .getByRole("tab", { name: /library/i })
        .or(page.getByText(/all photos/i))
        .first()
    ).toBeVisible({
      timeout: 10_000
    })
  })
})
