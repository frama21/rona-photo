/** Library catalog drawer on a phone (UID §8.4): a collection renamed from its row menu keeps the rename input focused
 *  (the closing menu used to take focus back, so the input's blur ended the rename at once). */
import { test, expect, devices } from "@playwright/test"
import { createProjectWithPhoto } from "../../../../../e2e/flows/helpers"

test.use({ ...devices["Pixel 7"] })

test("a collection is renamed from its row menu in the phone drawer", async ({ page }) => {
  test.setTimeout(90_000)
  await createProjectWithPhoto(page, "touch")
  /** Edge swipe from the left opens the drawer. */
  const openDrawer = () =>
    page.evaluate(() => {
      const el = document.elementFromPoint(5, 400)!
      const touch = (x: number) => new Touch({ identifier: 1, target: el, clientX: x, clientY: 400 })
      const fire = (type: string, x: number) =>
        el.dispatchEvent(
          new TouchEvent(type, {
            bubbles: true,
            cancelable: true,
            touches: type === "touchend" ? [] : [touch(x)],
            changedTouches: [touch(x)]
          })
        )
      fire("touchstart", 5)
      fire("touchmove", 80)
      fire("touchmove", 160)
      fire("touchend", 160)
    })
  await openDrawer()
  const drawer = page.getByRole("dialog", { name: "Catalog" })
  await drawer.getByRole("button", { name: "New collection" }).click()
  await drawer.getByRole("textbox", { name: "New collection name" }).fill("Venue")
  await page.keyboard.press("Enter")
  if (!(await drawer.isVisible())) await openDrawer() // a new collection becomes the filter, which closes the drawer

  // Focus is on another control of the drawer when the row menu opens (as after a tap there).
  await drawer.getByRole("button", { name: /All photos/ }).focus()
  await drawer.getByRole("button", { name: /^Venue/ }).dispatchEvent("contextmenu", { button: 2 })
  await page.getByRole("menuitem", { name: "Rename" }).click()
  const input = drawer.getByRole("textbox", { name: "Rename collection" })
  await expect(input).toBeFocused()
  await input.fill("Venue picks")
  await page.keyboard.press("Enter")
  await expect(drawer.getByRole("button", { name: /^Venue picks/ })).toBeVisible()
})
