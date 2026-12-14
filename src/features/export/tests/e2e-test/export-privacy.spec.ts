/** Export dialog location privacy (SRS-NFR-017): GPS defaults off, with an explicit warning when turned on. */
import { test, expect } from "@playwright/test"
import { createProjectWithPhoto } from "../../../../../e2e/flows/helpers"

test("include location defaults off and warns when a photo has location", async ({ page }) => {
  test.setTimeout(90_000)
  await createProjectWithPhoto(page, "export-privacy")

  // Give the photo a location via the metadata panel
  await page.getByRole("gridcell").first().click()
  const panel = page.getByRole("complementary", { name: "Metadata panel" })
  await panel.locator("#meta-location").fill("-8.409518, 115.188919")
  await panel.locator("#meta-location").blur()
  await expect(panel.locator("#meta-location")).toHaveValue(/-8\.4095/)

  await page.getByRole("button", { name: "Export", exact: true }).first().click()
  const dialog = page.getByRole("dialog")
  await dialog.waitFor()

  const includeLocation = dialog.getByRole("switch", { name: /Location \(GPS\)/ })
  await expect(includeLocation).toBeVisible()
  await expect(includeLocation).not.toBeChecked()
  await expect(dialog.getByText(/carry location data/)).toBeHidden()

  await includeLocation.click()
  await expect(dialog.getByText(/carry location data/)).toBeVisible()
})
