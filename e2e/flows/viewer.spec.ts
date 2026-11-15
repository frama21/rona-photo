/**
 * Develop viewer interactions (UID §7.2): zoom, keyboard tools, before/after, crop toolbar, mask gizmo, retouch.
 * The safety net for splitting the ImageViewer hotspot (WP-1.6): every behaviour below must survive the refactor.
 */
import { test, expect, type Page } from "@playwright/test"

async function openDevelop(page: Page) {
  await page.goto("/")
  await page.getByRole("button", { name: /new project/i }).click()
  await page.getByRole("textbox").first().fill("viewer")
  await page.getByRole("button", { name: "Create" }).click()
  await page.waitForSelector('input[type="file"]', { state: "attached" })
  await page.evaluate(async () => {
    const c = new OffscreenCanvas(1200, 800)
    const ctx = c.getContext("2d")!
    const g = ctx.createLinearGradient(0, 0, 1200, 800)
    g.addColorStop(0, "#284")
    g.addColorStop(1, "#c93")
    ctx.fillStyle = g
    ctx.fillRect(0, 0, 1200, 800)
    const blob = await c.convertToBlob({ type: "image/jpeg", quality: 0.9 })
    const dt = new DataTransfer()
    dt.items.add(new File([blob], "viewer.jpg", { type: "image/jpeg" }))
    const input = document.querySelector('input[type="file"]') as HTMLInputElement
    input.files = dt.files
    input.dispatchEvent(new Event("change", { bubbles: true }))
  })
  await page
    .getByRole("button", { name: /^Import( \d+)?/ })
    .last()
    .click()
  const photo = page.getByRole("gridcell").first()
  await photo.waitFor({ timeout: 60_000 })
  await photo.dblclick()
  await page.getByRole("application", { name: "Image viewer" }).waitFor({ timeout: 60_000 })
}

const viewer = (page: Page) => page.getByRole("application", { name: "Image viewer" })
const canvas = (page: Page) => viewer(page).locator("canvas").first()

test("zoom, fit, before/after, tools and gizmos in the Develop viewer", async ({ page }) => {
  test.setTimeout(120_000)
  await openDevelop(page)
  await expect
    .poll(async () => (await canvas(page).boundingBox())?.width ?? 0, { timeout: 30_000 })
    .toBeGreaterThan(50)

  // Zoom buttons and the readout
  await page.getByRole("button", { name: "Fit to screen" }).click()
  await page.waitForTimeout(300) // NOSONAR: fit-to-screen zoom animation has no end event to await
  const fitWidth = (await canvas(page).boundingBox())!.width
  await page.getByRole("button", { name: "Zoom to 100%" }).click()
  await expect.poll(async () => (await canvas(page).boundingBox())!.width).not.toBeCloseTo(fitWidth, -1)
  await page.getByRole("button", { name: "Fit to screen" }).click()
  await expect.poll(async () => (await canvas(page).boundingBox())!.width).toBeCloseTo(fitWidth, -1)

  // ctrl+wheel zooms around the cursor
  const box = (await viewer(page).boundingBox())!
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2)
  await page.keyboard.down("Control")
  await page.mouse.wheel(0, -300)
  await page.keyboard.up("Control")
  await expect.poll(async () => (await canvas(page).boundingBox())!.width).toBeGreaterThan(fitWidth + 5)
  await page.getByRole("button", { name: "Fit to screen" }).click()

  // Before / After badge
  await viewer(page).getByRole("button", { name: "Before / After" }).click()
  await expect(viewer(page).getByText("BEFORE")).toBeVisible()
  await viewer(page).getByRole("button", { name: "Before / After" }).click()
  await expect(viewer(page).getByText("BEFORE")).toBeHidden()

  // Crop tool: toolbar appears, Escape leaves it
  await page.getByRole("toolbar", { name: "Tools" }).getByRole("button", { name: "Crop & Straighten" }).click()
  await expect(viewer(page).getByRole("combobox", { name: "Crop aspect ratio" })).toBeVisible()
  await viewer(page).getByRole("button", { name: "Done" }).click()
  await expect(viewer(page).getByRole("combobox", { name: "Crop aspect ratio" })).toBeHidden()
  await expect(viewer(page)).toHaveClass(/cursor-grab/)

  // Quick rating menu is touch-only: it must not open on a mouse long-press
  await page.mouse.move(box.x + 100, box.y + 100)
  await page.mouse.down()
  await page.waitForTimeout(700) // NOSONAR: deliberate long-press duration
  await page.mouse.up()
  await expect(page.getByRole("group", { name: "Quick rating" })).toBeHidden()

  // Canvas still renders (non-trivial screenshot)
  expect((await canvas(page).screenshot()).length).toBeGreaterThan(2000)
})

test("touch: holding a finger on the photo shows the original until release; a drag does not", async ({
  page
}) => {
  test.setTimeout(120_000)
  await openDevelop(page)
  const stage = viewer(page)
  const box = (await stage.boundingBox())!
  const [x, y] = [box.x + box.width / 2, box.y + box.height / 2]
  const fire = (type: string, dx = 0) =>
    stage.evaluate(
      (el, a) => {
        const target = el.querySelector("canvas") ?? el
        target.dispatchEvent(
          new PointerEvent(a.type, {
            pointerId: 7,
            pointerType: "touch",
            isPrimary: true,
            bubbles: true,
            clientX: a.x + a.dx,
            clientY: a.y
          })
        )
        if (a.type === "pointerup")
          window.dispatchEvent(new PointerEvent("pointerup", { pointerId: 7, pointerType: "touch" }))
      },
      { type, x, y, dx }
    )

  await fire("pointerdown")
  await expect(stage.getByText("BEFORE")).toBeVisible()
  await fire("pointerup")
  await expect(stage.getByText("BEFORE")).toBeHidden()

  await fire("pointerdown")
  await fire("pointermove", 40) // moved past the slop: a pan, not a peek
  await page.waitForTimeout(450) // NOSONAR: outlast the peek hold delay to prove BEFORE never shows
  await expect(stage.getByText("BEFORE")).toBeHidden()
  await fire("pointerup")
})

test("clone/heal spots by keyboard and numbers: rings nudge with arrows, the panel edits position and source offset", async ({
  page
}) => {
  test.setTimeout(120_000)
  await openDevelop(page)
  await page.getByRole("button", { name: "Healing", exact: true }).first().click()
  await page.getByRole("button", { name: "Heal", exact: true }).click()
  const box = (await canvas(page).boundingBox())!
  await page.mouse.click(box.x + box.width * 0.5, box.y + box.height * 0.5) // place a spot

  const dest = page.getByRole("button", { name: "Spot 1, destination ring" })
  await expect(dest).toBeAttached()
  await page.locator("summary").filter({ hasText: "Spot 1" }).click() // opens the numeric fields
  const x = page.getByRole("textbox", { name: "Spot 1: X (%)" })
  const before = Number(await x.inputValue())
  await dest.focus()
  await page.keyboard.press("Shift+ArrowRight")
  await expect.poll(async () => Number(await x.inputValue())).toBeGreaterThan(before)
  await expect(page.getByRole("status").filter({ hasText: /Spot 1 destination/ })).toBeVisible()

  const offset = page.getByRole("textbox", { name: "Spot 1: Source ΔX (%)" })
  await offset.fill("-10")
  await offset.press("Enter")
  await expect(offset).toHaveValue("-10.0")
  await page.getByRole("button", { name: "Spot 1, source ring" }).focus()
  await page.keyboard.press("Shift+ArrowRight")
  await expect.poll(async () => Number(await offset.inputValue())).toBeGreaterThan(-10)
})
