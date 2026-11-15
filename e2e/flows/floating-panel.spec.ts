/** Mid widths (design guide, AppShell): from 1080 px the right panel sits beside the canvas; from 1024 to 1079 px it floats. */
import { test, expect } from "@playwright/test"
import { createProjectWithPhoto } from "./helpers"

test("the right panel floats between 1024 and 1079 px (toggle or Escape) and sits beside the canvas above", async ({
  page
}) => {
  test.setTimeout(120_000)
  await page.setViewportSize({ width: 1280, height: 800 })
  await createProjectWithPhoto(page, "floating")
  await page.getByRole("gridcell").first().dblclick()
  const histogramHint = page.getByText("No exposure EXIF")
  await expect(histogramHint).toBeVisible()
  await expect(page.getByRole("button", { name: /side panel/i })).toBeHidden()

  await page.setViewportSize({ width: 1050, height: 800 })
  await expect(histogramHint).toBeHidden()
  const toggle = page.getByRole("button", { name: "Show side panel" })
  await toggle.click()
  await expect(histogramHint).toBeVisible()
  await page.getByRole("button", { name: "Hide side panel" }).click()
  await expect(histogramHint).toBeHidden()
  await toggle.click()
  await expect(histogramHint).toBeVisible()
  await page.keyboard.press("Escape")
  await expect(histogramHint).toBeHidden()
})
