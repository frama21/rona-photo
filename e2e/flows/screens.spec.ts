/** Screens (WP-2.7, UI/UX §5): Welcome hierarchy, a fixed top bar, thumbnail-size slider, export summary. */
import { test, expect } from "@playwright/test"
import { createProjectWithPhoto } from "./helpers"

test("Welcome: New project is the primary action, the privacy line and Help/Settings are present", async ({
  page
}) => {
  await page.goto("/")
  const newProject = page.getByRole("button", { name: /^New project/ })
  const open = page.getByRole("button", { name: /^Open folder/ })
  await expect(newProject).toBeVisible()
  await expect(open).toBeVisible()
  const [a, b] = [await newProject.boundingBox(), await open.boundingBox()]
  expect(a!.y).toBeLessThan(b!.y) // primary first
  await expect(page.getByText("Your photos never leave this device.")).toBeVisible()
  await expect(page.getByRole("button", { name: "Help" })).toBeVisible()
  await expect(page.getByRole("button", { name: "Settings", exact: true })).toBeVisible()
})

test("top bar: Help and Settings do not move between Library and Develop; project menu; thumbnail slider", async ({
  page
}) => {
  test.setTimeout(120_000)
  await createProjectWithPhoto(page, "screens")
  const help = page.getByRole("button", { name: "Help" })
  const settings = page.getByRole("button", { name: "Settings", exact: true })
  const lib = [await help.boundingBox(), await settings.boundingBox()]
  await expect(page.getByRole("slider", { name: "Thumbnail size" })).toBeVisible()
  await page.getByRole("gridcell").first().dblclick()
  await page.getByRole("application", { name: "Image viewer" }).waitFor({ timeout: 60_000 })
  await expect(page.getByRole("banner").getByRole("button", { name: "Undo" })).toBeVisible()
  await expect(page.getByRole("banner").getByRole("button", { name: "Redo" })).toBeVisible()
  await expect(page.getByRole("banner").getByRole("button", { name: "Before / After" })).toBeVisible()
  // the page-enter animation (scale 0.985 → 1, 160 ms) must have finished before positions are comparable
  await expect
    .poll(async () => {
      const [h, st] = [await help.boundingBox(), await settings.boundingBox()]
      return [h, st].every((b, i) => Math.abs(b!.x - lib[i]!.x) < 0.5 && Math.abs(b!.y - lib[i]!.y) < 0.5)
    })
    .toBe(true)
  expect(lib[0]!.height).toBeLessThanOrEqual(48)
})

test("export dialog: a live summary line says what will be produced", async ({ page }) => {
  test.setTimeout(120_000)
  await createProjectWithPhoto(page, "export-summary")
  await page.getByRole("button", { name: "Export", exact: true }).click()
  const dialog = page.getByRole("dialog", { name: "Export" })
  await expect(dialog.getByText(/^JPEG · quality \d+ · .* · sRGB · 1 photo$/)).toBeVisible()
  await dialog.getByRole("combobox", { name: "Format" }).click()
  await page.getByRole("option", { name: "PNG" }).click()
  await expect(dialog.getByText(/^PNG · (8|16)-bit · .* · 1 photo$/)).toBeVisible()
})
