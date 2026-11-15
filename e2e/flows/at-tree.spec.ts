/**
 * What a screen reader is given for the six AT scripts of the Test Plan §10.4 (SRS-A11-015/017, TC-088): roles, names and
 * values from the accessibility tree, and the announcements. This does not replace running NVDA, VoiceOver and TalkBack
 * (at-matrix.md) — it keeps the tree they read from regressing between those runs.
 */
import { test, expect } from "@playwright/test"
import { createProjectWithPhoto } from "./helpers"

test("the accessibility tree carries the names, roles and values of the AT scripts", async ({ page }) => {
  test.setTimeout(180_000)
  await createProjectWithPhoto(page, "at")

  // (2) navigate the grid and open a photo
  const grid = page.getByRole("grid", { name: "Photo grid" })
  await expect(grid).toMatchAriaSnapshot(`
    - grid "Photo grid":
      - row:
        - gridcell /flow\\.jpg/
  `)
  await grid.getByRole("gridcell").first().dblclick()
  const viewer = page.getByRole("application", { name: "Image viewer" })
  await viewer.waitFor({ timeout: 60_000 })
  // the canvas is described for people who cannot see it (SRS-A11-002)
  await expect(viewer).toHaveAccessibleDescription(
    /flow\.jpg.*1200 × 800 px\. No edits\. Showing the edited version\./
  )

  // (3) change Exposure and hear the value
  const exposure = page.getByRole("slider", { name: "Exposure", exact: true })
  await exposure.focus()
  await page.keyboard.press("ArrowRight")
  await expect(exposure).toHaveAttribute("aria-valuetext", /\+?0[.,]01/)
  await expect(exposure).toHaveAttribute("aria-valuemin", "-5")
  await expect(exposure).toHaveAttribute("aria-valuemax", "5")

  // (4) crop numerically
  await page.getByRole("toolbar", { name: "Tools" }).getByRole("button", { name: "Crop & Straighten" }).click()
  for (const name of ["X", "Y", "Width", "Height"])
    await expect(page.getByRole("textbox", { name, exact: true })).toBeVisible()
  await expect(page.getByRole("button", { name: "Resize crop, right edge" })).toBeVisible()
  await page.getByRole("textbox", { name: "Width", exact: true }).fill("800")
  await page.keyboard.press("Enter")
  await expect(page.getByRole("status").filter({ hasText: /^Crop \d+ × \d+ px/ })).toBeVisible()
  await page.keyboard.press("Enter") // Done

  // (5) export and hear completion
  await page.getByRole("tab", { name: /library/i }).click()
  await page.getByRole("button", { name: "Export", exact: true }).first().click()
  const dialog = page.getByRole("dialog", { name: "Export" })
  await expect(dialog).toMatchAriaSnapshot(`
    - dialog "Export":
      - heading "Export"
  `)
  await dialog.getByRole("button", { name: /download/i }).click()
  const download = page.waitForEvent("download", { timeout: 90_000 })
  await dialog
    .getByRole("button", { name: /^Export/ })
    .last()
    .click()
  await download
  await expect(
    page
      .getByRole("status")
      .filter({ hasText: /export/i })
      .first()
  ).toBeVisible()

  // (6) switch language and hear labels
  await page.getByRole("button", { name: "Settings", exact: true }).click()
  // Language lives under Appearance (Settings opens on About).
  const settings = page.getByRole("dialog", { name: "Settings" })
  await settings
    .getByRole("tablist", { name: "Settings sections" })
    .getByRole("tab", { name: "Appearance" })
    .click()
  await settings.getByRole("combobox", { name: "Language" }).click()
  await page.getByRole("option", { name: "Bahasa Indonesia" }).click()
  await expect(page.locator("html")).toHaveAttribute("lang", "id")
  await expect(page.getByRole("dialog", { name: "Pengaturan" })).toBeVisible()
})
