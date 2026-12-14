/** Library sidebar (UID §7.1): collections, smart collections, keywords and filters. */
import { test, expect } from "@playwright/test"
import { createProjectWithPhoto } from "../../../../../e2e/flows/helpers"

test("collections, smart collections and filters work in the sidebar", async ({ page }) => {
  test.setTimeout(90_000)
  await createProjectWithPhoto(page, "sidebar")
  const side = page.getByRole("complementary", { name: "Catalog sidebar" })

  // All photos row shows the count
  await expect(side.getByRole("button", { name: /All photos/ })).toContainText("1")
  await expect(side.getByText("No collections yet")).toBeVisible()
  await expect(side.getByText("No keywords yet")).toBeVisible()

  // Create a collection: Enter commits, becomes the active filter
  await side.getByRole("button", { name: "New collection" }).click()
  await side.getByRole("textbox", { name: "New collection name" }).fill("Best")
  await page.keyboard.press("Enter")
  const best = side.getByRole("button", { name: /Best/ })
  await expect(best).toHaveAttribute("aria-current", "true")
  await expect(best).toContainText("0")

  // Add the selected photo through the context menu
  await side.getByRole("button", { name: /All photos/ }).click()
  await page.getByRole("gridcell").first().click()
  await best.click({ button: "right" })
  await page.getByRole("menuitem", { name: /Add 1 selected/ }).click()
  await expect(best).toContainText("1")

  // Rename
  await best.click({ button: "right" })
  await page.getByRole("menuitem", { name: "Rename" }).click()
  await side.getByRole("textbox", { name: "Rename collection" }).fill("Keepers")
  await page.keyboard.press("Enter")
  await expect(side.getByRole("button", { name: /Keepers/ })).toBeVisible()

  // Smart collection through its dialog
  await side.getByRole("button", { name: "New smart collection" }).click()
  const dialog = page.getByRole("dialog", { name: "New smart collection" })
  await dialog.getByRole("textbox", { name: "Smart collection name" }).fill("Top")
  await dialog.getByRole("textbox", { name: "Rule 1 value" }).fill("5")
  await dialog.getByRole("button", { name: "Add rule" }).click()
  await expect(dialog.getByRole("textbox", { name: "Rule 2 value" })).toBeVisible()
  await dialog.getByRole("button", { name: "Create" }).click()
  await expect(side.getByRole("button", { name: /Top/ })).toBeVisible()
  await side.getByRole("button", { name: /Top/ }).click()
  await expect(side.getByRole("button", { name: /Top/ })).toHaveAttribute("aria-current", "true")

  // Filters: min rating hides the unrated photo, Reset brings it back
  await side.getByRole("button", { name: /All photos/ }).click()
  await side.getByRole("button", { name: "Rate 3 stars" }).click()
  await expect(page.getByRole("gridcell")).toHaveCount(0)
  await side.getByRole("button", { name: "Reset filters" }).click()
  await expect(page.getByRole("gridcell")).toHaveCount(1)
  await side.getByRole("button", { name: "Filter red label" }).click()
  await expect(side.getByRole("button", { name: "Filter red label" })).toHaveAttribute("aria-pressed", "true")
  await side.getByRole("button", { name: "Reset filters" }).click()

  // Delete a collection (confirm dialog)
  await side.getByRole("button", { name: /Keepers/ }).click({ button: "right" })
  await page.getByRole("menuitem", { name: "Delete" }).click()
  await page
    .getByRole("dialog")
    .getByRole("button", { name: /^(OK|Delete|Remove|Reset|Clear all)$/ })
    .click()
  await expect(side.getByText("No collections yet")).toBeVisible()
})

test("collections reorder without dragging: Alt+arrows and Move up/down/top/bottom, with the new position announced", async ({
  page
}) => {
  test.setTimeout(90_000)
  await createProjectWithPhoto(page, "reorder")
  const side = page.getByRole("complementary", { name: "Catalog sidebar" })
  for (const name of ["Alpha", "Beta", "Gamma"]) {
    await side.getByRole("button", { name: "New collection" }).click()
    await side.getByRole("textbox", { name: "New collection name" }).fill(name)
    await page.keyboard.press("Enter")
  }
  const order = async () =>
    (await side.getByRole("button", { name: /^(Alpha|Beta|Gamma)/ }).allInnerTexts()).map(t =>
      t.split("\n")[0].trim()
    )
  expect(await order()).toEqual(["Alpha", "Beta", "Gamma"])

  // Keyboard: Alt+ArrowDown on the focused row moves it down, Alt+Shift+ArrowUp sends it to the top
  await side.getByRole("button", { name: /^Alpha/ }).focus()
  await page.keyboard.press("Alt+ArrowDown")
  await expect.poll(order).toEqual(["Beta", "Alpha", "Gamma"])
  await expect(page.getByRole("status").filter({ hasText: "Alpha moved to position 2 of 3" })).toBeVisible()
  await side.getByRole("button", { name: /^Gamma/ }).focus()
  await page.keyboard.press("Alt+Shift+ArrowUp")
  await expect.poll(order).toEqual(["Gamma", "Beta", "Alpha"])

  // Menu: Move to bottom
  await side.getByRole("button", { name: /^Gamma/ }).click({ button: "right" })
  await page.getByRole("menuitem", { name: "Move to bottom" }).click()
  await expect.poll(order).toEqual(["Beta", "Alpha", "Gamma"])
})
