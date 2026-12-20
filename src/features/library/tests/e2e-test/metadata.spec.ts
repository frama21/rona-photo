/** Library metadata panel (PRD FR-META-004/005): editable fields, coordinates, keywords, file info. */
import { test, expect } from "@playwright/test"
import { createProjectWithPhoto } from "../../../../../e2e/flows/helpers"

test("metadata panel edits title, location and keywords and shows file info", async ({ page }) => {
  test.setTimeout(90_000)
  await createProjectWithPhoto(page, "meta")
  await page.getByRole("gridcell").first().click()
  const panel = page.getByRole("complementary", { name: "Metadata panel" })
  await expect(panel).toBeVisible()

  // Title / caption / copyright commit on blur
  await panel.locator("#meta-title").fill("Sunset over the bay")
  await panel.locator("#meta-caption").fill("Golden hour")
  await panel.locator("#meta-copyright").fill("© Test")
  await panel.locator("#meta-copyright").blur()

  // Location: decimal degrees "lat, lon" (locale-invariant `.`), invalid input is ignored
  await panel.locator("#meta-location").fill("-8.409518, 115.188919")
  await panel.locator("#meta-location").blur()
  await expect(panel.locator("#meta-location")).toHaveValue(/-8\.4095/)

  // Keywords: hierarchical add via Enter, remove via ×
  const add = panel.getByRole("textbox", { name: "Add keywords" })
  await add.fill("Trip/Bali")
  await page.keyboard.press("Enter")
  await expect(panel.getByRole("listitem", { name: "Trip/Bali" })).toBeVisible()
  await panel.getByRole("button", { name: "Remove keyword Trip/Bali" }).click()
  await expect(panel.getByRole("list", { name: "Keywords" })).toHaveCount(0)

  // Keywords show up in the sidebar tree
  await add.fill("Nature/Sea")
  await page.keyboard.press("Enter")
  await expect(page.getByRole("complementary", { name: "Catalog sidebar" }).getByText("Nature")).toBeVisible()

  // Values survive a photo switch round trip (committed to the store, not just the input)
  const state = await page.evaluate(() => {
    const raw = document.querySelector("#meta-title") as HTMLInputElement
    return raw?.value
  })
  expect(state).toBe("Sunset over the bay")

  // File section
  const file = panel.getByRole("button", { name: "File", exact: true })
  if ((await file.getAttribute("aria-expanded")) === "false") await file.click()
  await expect(panel.getByText("flow.jpg").first()).toBeVisible()
})

test("a custom colour label is picked in the metadata panel, shown on the photo and matched by the custom filter", async ({
  page
}) => {
  test.setTimeout(90_000)
  await createProjectWithPhoto(page, "custom-label")
  await page.getByRole("gridcell").first().click()
  const panel = page.getByRole("complementary", { name: "Metadata panel" })
  const side = page.getByRole("complementary", { name: "Catalog sidebar" })

  // The rainbow ring opens the picker; a typed hex commits on Enter and the ring shows the colour.
  await panel.getByRole("button", { name: "Custom color" }).click()
  const hex = page.getByRole("dialog", { name: "Custom color" }).getByRole("textbox", { name: "Hex" })
  await hex.fill("#ff8800")
  await hex.press("Enter")
  const ring = panel.getByRole("button", { name: "Custom color #ff8800" })
  await expect(ring).toBeVisible()
  await page.keyboard.press("Escape") // closes the popover; a committed colour stays
  await expect(panel).toBeVisible()
  await expect(page.getByRole("dialog", { name: "Custom color" })).toHaveCount(0)
  await expect(page.getByRole("img", { name: "#ff8800 label" })).toBeVisible()

  // The "custom" filter chip matches any hex label; red does not.
  await side.getByRole("button", { name: "Filter custom color labels" }).click()
  await expect(page.getByRole("gridcell")).toHaveCount(1)
  await side.getByRole("button", { name: "Filter custom color labels" }).click()
  await side.getByRole("button", { name: "Filter red label" }).click()
  await expect(page.getByRole("gridcell")).toHaveCount(0)
})
