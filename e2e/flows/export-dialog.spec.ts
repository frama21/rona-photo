/** Export dialog form behaviour (UID §14.3): conditional fields, watermark options, destination choices. */
import { test, expect } from "@playwright/test"
import { createProjectWithPhoto } from "./helpers"

test("export dialog shows the right fields for each option", async ({ page }) => {
  test.setTimeout(90_000)
  await createProjectWithPhoto(page, "export-ui")
  await page.getByRole("button", { name: "Export" }).click()
  const dialog = page.getByRole("dialog")
  await dialog.waitFor()
  const pick = async (trigger: string, option: string | RegExp) => {
    await dialog.getByRole("combobox", { name: trigger }).click()
    await page.getByRole("option", { name: option }).click()
  }

  // JPEG: quality slider, no bit depth
  await expect(dialog.locator(`[aria-label="JPEG quality"]`)).toBeVisible()
  await expect(dialog.getByRole("combobox", { name: "Bit Depth" })).toBeHidden()

  // PNG: bit depth appears, quality goes; 16-bit explains itself
  await pick("Format", "PNG")
  await expect(dialog.locator(`[aria-label="JPEG quality"]`)).toBeHidden()
  await pick("Bit Depth", "16-bit")
  await expect(dialog.getByText(/Full 16-bit from the render pipeline/)).toBeVisible()

  // TIFF + non-sRGB warns that TIFF stays sRGB
  await pick("Format", "TIFF")
  await pick("Color Space", "Adobe RGB")
  await expect(dialog.getByText(/TIFF exports stay sRGB/)).toBeVisible()

  // Resize: a value field appears with the right unit
  await expect(dialog.getByRole("spinbutton", { name: /Target size/ })).toBeHidden()
  await pick("Resize", "Long Edge")
  await expect(dialog.getByRole("spinbutton", { name: "Target size in pixels" })).toBeVisible()
  await pick("Resize", "Megapixels")
  await expect(dialog.getByRole("spinbutton", { name: "Target megapixels" })).toBeVisible()

  // Watermark: text field, then graphic chooser, position/opacity/scale
  await dialog.getByRole("switch", { name: "Watermark" }).click()
  await expect(dialog.getByRole("textbox", { name: "Watermark text" })).toBeVisible()
  await dialog.getByRole("button", { name: "Graphic" }).click()
  await expect(dialog.getByRole("button", { name: "Choose Logo…" })).toBeVisible()
  await expect(dialog.locator(`[aria-label="Watermark size"]`)).toBeVisible()
  await expect(dialog.getByRole("combobox", { name: "Position" })).toBeVisible()

  // Destination: folder is chosen by default when a picker exists, Downloads always available
  await pick("Destination", /Downloads/)
  await expect(dialog.getByText("Files go to your browser's download folder.")).toBeVisible()

  // Naming template is editable and shows tokens
  await dialog.getByRole("textbox", { name: "File Naming" }).fill("{Date}-{Sequence}")
  await expect(dialog.getByRole("textbox", { name: "File Naming" })).toHaveValue("{Date}-{Sequence}")
})
