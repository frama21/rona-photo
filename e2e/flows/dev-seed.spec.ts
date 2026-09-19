/** The dev-only demo seeder (lazy-loaded, absent from production builds — `pnpm check:dist`) still works in dev. */
import { test, expect } from "@playwright/test"

test("Settings ▸ Performance ▸ Developer seeds demo photos in a dev build", async ({ page }) => {
  await page.goto("/")
  await page.getByRole("button", { name: /new project/i }).click()
  await page.getByRole("textbox").first().fill("seed")
  await page.getByRole("button", { name: "Create" }).click()
  await page.getByRole("button", { name: "Close" }).click()
  await page.getByRole("button", { name: "More actions" }).click()
  await page.getByRole("menuitem", { name: /settings/i }).click()
  await page.getByRole("button", { name: "Performance" }).click()
  await page.getByLabel("Number of demo photos to seed").fill("40")
  await page.getByRole("button", { name: "Seed demo catalog" }).click()
  await expect(page.getByText("Seeded 40 demo photos")).toBeVisible({ timeout: 30_000 })
})
