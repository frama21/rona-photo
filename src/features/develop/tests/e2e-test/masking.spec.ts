/**
 * Masking panel and on-canvas gizmos (PRD L3.5, UID §7.3): create each mask kind, drag it on the photo, see the history
 * entry, delete/clear. Safety net for splitting MaskGizmos and MaskingPanel (WP-1.6c).
 */
import { test, expect, type Page } from "@playwright/test"
import { createProjectWithPhoto } from "../../../../../e2e/flows/helpers"

const viewer = (page: Page) => page.getByRole("application", { name: "Image viewer" })

async function openMasking(page: Page) {
  await createProjectWithPhoto(page, "masks")
  await page.getByRole("gridcell").first().dblclick()
  await viewer(page).waitFor({ timeout: 60_000 })
  await expect
    .poll(async () => (await viewer(page).locator("canvas").first().boundingBox())?.width ?? 0, {
      timeout: 30_000
    })
    .toBeGreaterThan(50)
  const trigger = page.getByRole("toolbar", { name: "Tools" }).getByRole("button", { name: "Masking" })
  if ((await trigger.getAttribute("aria-pressed")) === "false") await trigger.click()
}

async function create(page: Page, kind: "Brush" | "Linear gradient" | "Radial gradient") {
  await page.getByRole("button", { name: "Create mask" }).click()
  await page.getByRole("menuitem", { name: new RegExp(`^${kind}`) }).click()
  await expect(page.getByRole("menuitem", { name: new RegExp(`^${kind}`) })).toBeHidden()
}

async function drag(page: Page, from: [number, number], to: [number, number]) {
  const b = (await viewer(page).locator("canvas").first().boundingBox())!
  await page.mouse.move(b.x + b.width * from[0], b.y + b.height * from[1])
  await page.mouse.down()
  await page.mouse.move(b.x + b.width * to[0], b.y + b.height * to[1], { steps: 8 })
  await page.mouse.up()
}

test("linear, radial and brush masks are created by dragging and recorded in history", async ({ page }) => {
  test.setTimeout(150_000)
  await openMasking(page)
  await expect(page.getByText("No masks yet")).toBeVisible()

  // Linear gradient: a new mask is created by the tool; dragging places the two lines
  await create(page, "Linear gradient")
  await expect(page.getByText(/Mask 1: Linear Gradient/)).toBeVisible()
  await drag(page, [0.5, 0.2], [0.5, 0.7])
  await expect(page.getByRole("button", { name: "Linear gradient" }).first()).toBeVisible()

  // Radial gradient: drag out an ellipse; double-click of the rotate handle is covered by the unit tests of the math
  await create(page, "Radial gradient")
  await expect(page.getByText(/Mask 2: Radial Gradient/)).toBeVisible()
  await drag(page, [0.5, 0.5], [0.7, 0.65])
  await expect(page.getByRole("button", { name: "Radial gradient" }).first()).toBeVisible()

  // Brush: one stroke = one history entry
  await create(page, "Brush")
  await expect(page.getByText(/Mask 3: Brush/)).toBeVisible()
  await drag(page, [0.2, 0.3], [0.4, 0.4])
  // The left panel opens on Info; the stroke is listed under History
  await page.getByRole("tab", { name: "History" }).click()
  await expect(page.getByRole("button", { name: "Brush stroke" }).first()).toBeVisible()

  // Overlay switch is present and toggles
  const overlay = page.getByRole("switch", { name: "Overlay", exact: true })
  await expect(overlay).toBeChecked()
  await overlay.click()
  await expect(overlay).not.toBeChecked()

  // Delete one mask, then clear the rest (confirm dialog)
  await page.getByRole("button", { name: /Delete mask Mask 2/ }).click()
  await expect(page.getByText(/Mask 2: Radial Gradient/)).toBeHidden()
  await page.getByRole("button", { name: "Clear all", exact: true }).click()
  await page
    .getByRole("dialog")
    .getByRole("button", { name: /^(OK|Delete|Remove|Reset|Clear all)$/ })
    .click()
  await expect(page.getByText("No masks yet")).toBeVisible()
})

test("gradients by keyboard and numbers: handles nudge with arrows, fields edit position, direction and radius", async ({
  page
}) => {
  test.setTimeout(150_000)
  await openMasking(page)

  await create(page, "Linear gradient")
  await drag(page, [0.5, 0.2], [0.5, 0.7]) // place it, then edit without the pointer
  // Position fields live under the selected mask's Shape tab
  await page.getByRole("tab", { name: "Shape" }).click()
  const startX = page.getByRole("textbox", { name: "X (%)" })
  const before = Number(await startX.inputValue())
  const start = page.getByRole("button", { name: "Gradient start point" })
  await start.focus()
  await page.keyboard.press("Shift+ArrowRight")
  await expect.poll(async () => Number(await startX.inputValue())).toBeGreaterThan(before)
  await expect(page.getByRole("status").filter({ hasText: /Gradient start point/ })).toBeVisible()
  await startX.fill("25")
  await startX.press("Enter")
  await expect(startX).toHaveValue("25.0")
  const direction = page.getByRole("textbox", { name: "Direction (°)" })
  await direction.fill("0")
  await direction.press("Enter")
  await expect(direction).toHaveValue("0.0")

  await create(page, "Radial gradient")
  await drag(page, [0.5, 0.5], [0.7, 0.65])
  await page.getByRole("tab", { name: "Shape" }).click()
  const rx = page.getByRole("textbox", { name: "Radius X (%)" })
  await rx.fill("30")
  await rx.press("Enter")
  await expect(rx).toHaveValue("30.0")
  await page.getByRole("button", { name: "Radial gradient horizontal radius" }).focus()
  await page.keyboard.press("Shift+ArrowLeft")
  await expect.poll(async () => Number(await rx.inputValue())).toBeLessThan(30)
})
