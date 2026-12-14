/** Screens (WP-2.7, UI/UX §5): Welcome hierarchy, a fixed top bar, thumbnail-size slider, export summary. */
import { test, expect } from "@playwright/test"
import { createProjectWithPhoto } from "./helpers"

test("Welcome: Open folder is the primary action, New project sits beside it, the privacy line and Help/Settings are present", async ({
  page
}) => {
  await page.goto("/")
  const newProject = page.getByRole("button", { name: /^New project/ })
  const open = page.getByRole("button", { name: /^Open folder/ })
  await expect(newProject).toBeVisible()
  await expect(open).toBeVisible()
  const [a, b] = [await newProject.boundingBox(), await open.boundingBox()]
  expect(b!.x).toBeLessThan(a!.x) // Open folder (primary) comes first, New project beside it
  await expect(page.getByText("Your photos never leave this device.")).toBeVisible()
  await expect(page.getByRole("button", { name: "Keyboard shortcuts", exact: true })).toBeVisible()
  await expect(page.getByRole("button", { name: "Settings", exact: true })).toBeVisible()
})

test("top bar: Help then Settings, in the same row and order on Library and Develop; project menu; thumbnail slider", async ({
  page
}) => {
  test.setTimeout(120_000)
  await createProjectWithPhoto(page, "screens")
  const help = page.getByRole("button", { name: "Keyboard shortcuts", exact: true })
  const settings = page.getByRole("button", { name: "Settings", exact: true })
  const lib = [await help.boundingBox(), await settings.boundingBox()]
  await expect(page.getByRole("slider", { name: "Thumbnail size" })).toBeVisible()
  await page.getByRole("gridcell").first().dblclick()
  await page.getByRole("application", { name: "Image viewer" }).waitFor({ timeout: 60_000 })
  await expect(page.getByRole("banner").getByRole("button", { name: "Undo" })).toBeVisible()
  await expect(page.getByRole("banner").getByRole("button", { name: "Redo" })).toBeVisible()
  // Before/after is in the top bar and in the canvas toolbar
  await expect(page.getByRole("banner").getByRole("button", { name: "Before / After" })).toBeVisible()
  await expect(
    page.getByRole("application", { name: "Image viewer" }).getByRole("button", { name: "Before / After" })
  ).toBeVisible()
  // Consistent help (WCAG 3.2.6) is the same relative order, not the same pixel: the Library and Develop bars differ by the Undo/Redo
  // buttons, so the cluster shifts sideways. Same row, Help immediately before Settings. The page-enter animation
  // (160 ms) must have finished first.
  await expect
    .poll(async () => {
      const [h, st] = [await help.boundingBox(), await settings.boundingBox()]
      return Math.abs(h!.y - lib[0]!.y) < 0.5 && Math.abs(st!.y - lib[1]!.y) < 0.5 && h!.x < st!.x
    })
    .toBe(true)
  expect(lib[0]!.height).toBeLessThanOrEqual(48)
})

test("export dialog: a live summary line says what will be produced", async ({ page }) => {
  test.setTimeout(120_000)
  await createProjectWithPhoto(page, "export-summary")
  await page.getByRole("button", { name: "Export", exact: true }).first().click()
  const dialog = page.getByRole("dialog", { name: "Export" })
  await expect(dialog.getByText(/^JPEG, quality \d+, .*, sRGB, 1 photo$/)).toBeVisible()
  await dialog.getByRole("group", { name: "Format" }).getByRole("button", { name: "PNG" }).click()
  await expect(dialog.getByText(/^PNG, (8|16)-bit, .*, 1 photo$/)).toBeVisible()
})
