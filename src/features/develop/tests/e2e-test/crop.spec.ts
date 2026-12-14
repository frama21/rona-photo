/**
 * Crop tool (PRD L3.7): handle drags, aspect presets, straighten, keyboard commit/revert.
 * Safety net for splitting CropOverlay (WP-1.6c). Output shape is observed through the canvas box after Done.
 */
import { test, expect, type Page } from "@playwright/test"
import { createProjectWithPhoto } from "../../../../../e2e/flows/helpers"

const viewer = (page: Page) => page.getByRole("application", { name: "Image viewer" })
const canvas = (page: Page) => viewer(page).locator("canvas").first()
const aspect = async (page: Page) => {
  const b = (await canvas(page).boundingBox())!
  return b.width / b.height
}

async function openCrop(page: Page) {
  await createProjectWithPhoto(page, "crop")
  await page.getByRole("gridcell").first().dblclick()
  await viewer(page).waitFor({ timeout: 60_000 })
  await expect
    .poll(async () => (await canvas(page).boundingBox())?.width ?? 0, { timeout: 30_000 })
    .toBeGreaterThan(50)
  await page.getByRole("button", { name: "Fit to screen" }).click()
  await page.waitForTimeout(300) // NOSONAR: fit-to-screen zoom animation has no end event to await
}

test("dragging a handle crops, Done applies it, Escape reverts", async ({ page }) => {
  test.setTimeout(120_000)
  await openCrop(page)
  const original = await aspect(page)
  const box = (await canvas(page).boundingBox())!

  // Free-aspect crop: pull the south-east corner in more horizontally than vertically
  await page.getByRole("toolbar", { name: "Tools" }).getByRole("button", { name: "Crop & Straighten" }).click()
  await expect(viewer(page).getByRole("combobox", { name: "Crop aspect ratio" })).toBeVisible()
  // The default aspect is locked to the original; "Free" lets the two axes move independently
  await viewer(page).getByRole("combobox", { name: "Crop aspect ratio" }).click()
  await page.getByRole("option", { name: "Free" }).click()
  await expect(page.getByRole("option", { name: "Free" })).toBeHidden() // a closing select still blocks pointer events
  const corner = { x: box.x + box.width, y: box.y + box.height }
  await page.mouse.move(corner.x - 2, corner.y - 2)
  await page.mouse.down()
  await page.mouse.move(corner.x - box.width * 0.4, corner.y - box.height * 0.1, { steps: 8 })
  await page.mouse.up()
  // A zoom left over from before the crop (a stray pinch on a phone) must not survive leaving the tool
  await viewer(page).dispatchEvent("wheel", { ctrlKey: true, deltaY: 200 })
  await viewer(page).getByRole("button", { name: "Done" }).click()
  await expect.poll(() => aspect(page)).toBeLessThan(original * 0.9)
  const fitted = (await canvas(page).boundingBox())!
  const stage = (await viewer(page).boundingBox())!
  expect(Math.max(fitted.width / stage.width, fitted.height / stage.height)).toBeGreaterThan(0.85)

  // Re-enter and revert with Escape: the crop entered with is restored
  const cropped = await aspect(page)
  await page.getByRole("toolbar", { name: "Tools" }).getByRole("button", { name: "Crop & Straighten" }).click()
  const b2 = (await canvas(page).boundingBox())!
  await page.mouse.move(b2.x + b2.width - 2, b2.y + b2.height - 2)
  await page.mouse.down()
  await page.mouse.move(b2.x + b2.width * 0.4, b2.y + b2.height * 0.4, { steps: 6 })
  await page.mouse.up()
  // Keys are ignored while a button has focus (audit F-21): opening the tool from its button leaves focus there.
  await page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur())
  await page.keyboard.press("Escape")
  await expect(viewer(page).getByRole("combobox", { name: "Crop aspect ratio" })).toBeHidden()
  await expect.poll(() => aspect(page)).toBeCloseTo(cropped, 1)
})

test("aspect presets, straighten badge and keyboard commit", async ({ page }) => {
  test.setTimeout(120_000)
  await openCrop(page)
  await page.getByRole("toolbar", { name: "Tools" }).getByRole("button", { name: "Crop & Straighten" }).click()

  // 1:1 preset makes a square crop
  await viewer(page).getByRole("combobox", { name: "Crop aspect ratio" }).click()
  await page.getByRole("option", { name: "1:1" }).click()
  await expect(page.getByRole("option", { name: "1:1" })).toBeHidden()
  await viewer(page).getByRole("button", { name: "Done" }).click()
  await expect.poll(() => aspect(page)).toBeCloseTo(1, 1)

  // Straighten: dragging outside the rect shows a live angle readout
  await page.getByRole("toolbar", { name: "Tools" }).getByRole("button", { name: "Crop & Straighten" }).click()
  const overlay = viewer(page).locator('[role="presentation"]').first()
  const ob = (await overlay.boundingBox())!
  await page.mouse.move(ob.x + 4, ob.y + ob.height / 2)
  await page.mouse.down()
  await page.mouse.move(ob.x + 60, ob.y + ob.height / 2, { steps: 5 })
  await expect(viewer(page).getByText(/^[+-]?\d+\.\d°$/)).toBeVisible()
  await page.mouse.up()

  // Arrow nudge then Enter commits and leaves the tool
  await page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur())
  await page.keyboard.press("ArrowLeft")
  await page.keyboard.press("Enter")
  await expect(viewer(page).getByRole("combobox", { name: "Crop aspect ratio" })).toBeHidden()
})

test("crop by keyboard and by numbers: handles resize with arrows, fields edit the rect, changes are announced", async ({
  page
}) => {
  test.setTimeout(120_000)
  await openCrop(page)
  await page.getByRole("toolbar", { name: "Tools" }).getByRole("button", { name: "Crop & Straighten" }).click()
  await viewer(page).getByRole("combobox", { name: "Crop aspect ratio" }).click()
  await page.getByRole("option", { name: "Free" }).click()
  await expect(page.getByRole("option", { name: "Free" })).toBeHidden()

  const width = page.getByRole("spinbutton", { name: "Width" }).or(page.getByRole("textbox", { name: "Width" }))
  const before = Number(await width.first().inputValue())
  expect(before).toBeGreaterThan(0)

  // Tab-reachable handle; ArrowLeft on the right edge shrinks the crop (Shift = 10 px steps)
  const edge = page.getByRole("button", { name: "Resize crop, right edge" })
  await edge.focus()
  await page.keyboard.press("Shift+ArrowLeft")
  await page.keyboard.press("Shift+ArrowLeft")
  await expect
    .poll(async () => Number(await width.first().inputValue()), { message: "width should shrink" })
    .toBeLessThan(before)
  await expect(page.getByRole("status").filter({ hasText: /^Crop \d/ })).toBeVisible()

  // Numeric entry: set the width, then the position
  await width.first().fill("1000")
  await width.first().press("Enter")
  await expect(width.first()).toHaveValue("1000")
  const x = page.getByRole("textbox", { name: "X", exact: true })
  await x.fill("50")
  await x.press("Enter")
  await expect(x).toHaveValue("50")
})

test.describe("on a phone", () => {
  test.use({ viewport: { width: 412, height: 915 }, hasTouch: true })

  test("the crop frame and guides stay up while an aspect is chosen", async ({ page }) => {
    test.setTimeout(120_000)
    await createProjectWithPhoto(page, "crop-phone")
    await page.getByRole("gridcell").first().click()
    await viewer(page).waitFor({ timeout: 60_000 })
    await page.getByRole("button", { name: "Crop", exact: true }).click()
    const handles = page.getByRole("button", { name: /^Resize crop/ })
    await expect(handles).toHaveCount(8)
    for (const ratio of ["1:1", "16:9"]) {
      await page.getByRole("combobox", { name: "Crop aspect ratio" }).click()
      await page.getByRole("option", { name: ratio, exact: true }).click()
      await expect(handles).toHaveCount(8)
    }
  })
})
