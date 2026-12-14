/** Export dialog form behaviour (UID §14.3): conditional fields, watermark options, destination choices. */
import { test, expect } from "@playwright/test"
import { createProjectWithPhoto } from "../../../../../e2e/flows/helpers"

test("export dialog shows the right fields for each option", async ({ page }) => {
  test.setTimeout(90_000)
  await createProjectWithPhoto(page, "export-ui")
  await page.getByRole("button", { name: "Export", exact: true }).first().click()
  const dialog = page.getByRole("dialog")
  await dialog.waitFor()
  const choose = (group: string, option: string | RegExp) =>
    dialog.getByRole("group", { name: group }).getByRole("button", { name: option }).click()
  const pick = async (trigger: string, option: string | RegExp) => {
    await dialog.getByRole("combobox", { name: trigger }).click()
    await page.getByRole("option", { name: option }).click()
  }

  // JPEG: quality slider, no bit depth
  await expect(dialog.locator(`[aria-label="JPEG quality"]`)).toBeVisible()
  await expect(dialog.getByRole("combobox", { name: "Bit depth" })).toBeHidden()

  // PNG: bit depth appears, quality goes; 16-bit explains itself
  await choose("Format", "PNG")
  await expect(dialog.locator(`[aria-label="JPEG quality"]`)).toBeHidden()
  await pick("Bit depth", "16-bit")
  await expect(dialog.getByText(/Full 16-bit from the render pipeline/)).toBeVisible()

  // TIFF + non-sRGB warns that TIFF stays sRGB
  await choose("Format", "TIFF")
  await pick("Color space", "Adobe RGB")
  await expect(dialog.getByText(/TIFF exports stay sRGB/)).toBeVisible()

  // Resize: a value field appears with the right unit
  await expect(dialog.getByRole("spinbutton", { name: /Target size/ })).toBeHidden()
  await pick("Resize", "Long edge")
  await expect(dialog.getByRole("spinbutton", { name: "Target size in pixels" })).toBeVisible()
  await pick("Resize", "Megapixels")
  await expect(dialog.getByRole("spinbutton", { name: "Target megapixels" })).toBeVisible()

  // Metadata: copyright is always written; camera info and location are independent switches
  await expect(dialog.getByText("Always included")).toBeVisible()
  await expect(dialog.getByRole("switch", { name: /Camera info/ })).toBeChecked()
  await expect(dialog.getByRole("switch", { name: /Location/ })).not.toBeChecked()

  // Watermark: the switch stays here; Edit opens the editor view with a 3×3 position grid, Back returns
  await dialog.getByRole("switch", { name: "Watermark" }).click()
  await dialog.getByRole("button", { name: "Edit the watermark" }).click()
  await expect(dialog.getByRole("textbox", { name: "Watermark text" })).toBeVisible()
  const grid = dialog.getByRole("radiogroup", { name: "Watermark position" })
  await expect(grid.getByRole("radio")).toHaveCount(9)
  await grid.getByRole("radio", { name: "Top left" }).click()
  await expect(grid.getByRole("radio", { name: "Top left" })).toBeChecked()
  await dialog.getByRole("button", { name: "Graphic" }).click()
  await expect(dialog.getByRole("button", { name: "Choose logo…" })).toBeVisible()
  await dialog.getByRole("button", { name: "Back" }).click()
  await expect(dialog.getByRole("button", { name: "Edit the watermark" })).toBeFocused()

  // Save to: folder is chosen by default when a picker exists, Downloads always available
  await choose("Save to", /Downloads/)
  await expect(dialog.getByText("Files go to your browser's download folder.")).toBeVisible()

  // Naming template is editable and shows tokens
  await dialog.getByRole("textbox", { name: "File name" }).fill("{Date}-{Sequence}")
  await expect(dialog.getByRole("textbox", { name: "File name" })).toHaveValue("{Date}-{Sequence}")
})
