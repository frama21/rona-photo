/** Remove from catalog is undoable (toast Undo within 8 s, or Ctrl/Cmd+Z in Library); the photo returns with its place. */
import { test, expect, type Page } from "@playwright/test"
import { createProjectWithPhoto } from "../../../../../e2e/flows/helpers"

/**
 * Removes the first photo through its context menu and confirms the dialog.
 * @param page - The page.
 */
async function removeFirstPhoto(page: Page): Promise<void> {
  await page.getByRole("gridcell").first().click({ button: "right" })
  await page.getByRole("menuitem", { name: "Remove from catalog" }).click()
  await page
    .getByRole("dialog")
    .getByRole("button", { name: /^(OK|Delete|Remove|Reset|Clear all)$/ })
    .click()
  await expect(page.getByRole("gridcell")).toHaveCount(0)
}

test("the Undo in the toast brings a removed photo back", async ({ page }) => {
  test.setTimeout(120_000)
  await createProjectWithPhoto(page, "undo-toast")
  await removeFirstPhoto(page)
  await page.getByRole("button", { name: "Undo", exact: true }).click()
  await expect(page.getByRole("gridcell")).toHaveCount(1)
})

test("Ctrl/Cmd+Z in Library brings a removed photo back", async ({ page }) => {
  test.setTimeout(120_000)
  await createProjectWithPhoto(page, "undo-key")
  await removeFirstPhoto(page)
  await page.keyboard.press("ControlOrMeta+z")
  await expect(page.getByRole("gridcell")).toHaveCount(1)
})
