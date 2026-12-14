/** Tone curve (ADR-0052): the Light row's Curve toggle, adding and dragging a point, keyboard, undo, reset. */
import { test, expect } from "@playwright/test"
import { createProjectWithPhoto } from "../../../../../e2e/flows/helpers"

test("Curve: open, add and drag a point, nudge it, undo and reset", async ({ page }) => {
  test.setTimeout(120_000)
  await createProjectWithPhoto(page, "tone-curve")
  await page.getByRole("gridcell").first().dblclick()
  await page.getByRole("application", { name: "Image viewer" }).waitFor({ timeout: 60_000 })

  // The row is Auto … Curve · reset: Auto first, Curve just before the panel reset.
  const curve = page.getByRole("button", { name: "Curve", exact: true })
  const auto = page.getByRole("button", { name: "Auto", exact: true })
  const reset = page.getByRole("button", { name: "Reset Light settings" })
  const [a, c, r] = await Promise.all([auto.boundingBox(), curve.boundingBox(), reset.boundingBox()])
  expect(a!.x).toBeLessThan(c!.x)
  expect(c!.x + c!.width).toBeLessThanOrEqual(r!.x)

  await curve.click()
  await expect(curve).toHaveAttribute("aria-pressed", "true")
  // The modes are round icon tabs (DS GraphEditor `cs-tone-modes`): named for screen readers, no text in the row.
  await expect(page.getByRole("tab", { name: "RGB" })).toHaveAttribute("aria-selected", "true")
  await expect(page.getByRole("tablist", { name: "Curve" })).toHaveText("")
  const graph = page.getByRole("group", { name: "RGB curve" })
  await expect(graph.getByRole("slider")).toHaveCount(2)

  // Press in the middle and drag up: one new point, the curve bends, the button shows it is edited.
  const box = (await graph.boundingBox())!
  await page.mouse.move(box.x + box.width * 0.5, box.y + box.height * 0.5)
  await page.mouse.down()
  await page.mouse.move(box.x + box.width * 0.5, box.y + box.height * 0.3, { steps: 5 })
  await page.mouse.up()
  const point = graph.getByRole("slider", { name: "Point 2 of 3" })
  await expect(point).toHaveAttribute("aria-valuetext", /Input 1[23]\d, output 1[67]\d/)
  await expect(page.getByRole("button", { name: "Curve (edited)" })).toBeVisible()

  // Keyboard: one step up per press.
  const before = Number(await point.getAttribute("aria-valuenow"))
  await point.focus()
  await page.keyboard.press("ArrowUp")
  await expect.poll(async () => Number(await point.getAttribute("aria-valuenow"))).toBeGreaterThan(before)

  // Undo takes the key press back, then the drag.
  await page.getByRole("button", { name: "Undo" }).first().click()
  await expect(point).toHaveAttribute("aria-valuenow", String(before))
  await page.getByRole("button", { name: "Undo" }).first().click()
  await expect(graph.getByRole("slider")).toHaveCount(2)

  // Redo, then the mode reset straightens it again.
  await page.getByRole("button", { name: "Redo" }).first().click()
  await expect(graph.getByRole("slider")).toHaveCount(3)
  await page.getByRole("button", { name: "Reset RGB" }).click()
  await expect(graph.getByRole("slider")).toHaveCount(2)
  await expect(page.getByRole("button", { name: "Curve", exact: true })).toBeVisible()
})

test("Parametric: drag a region, move an edge on the one track, no other sliders", async ({ page }) => {
  test.setTimeout(120_000)
  await createProjectWithPhoto(page, "tone-param")
  await page.getByRole("gridcell").first().dblclick()
  await page.getByRole("application", { name: "Image viewer" }).waitFor({ timeout: 60_000 })
  await page.getByRole("button", { name: "Curve", exact: true }).click()
  await page.getByRole("tab", { name: "Parametric" }).click()

  const graph = page.getByRole("group", { name: "Parametric curve" })
  await graph.scrollIntoViewIfNeeded()
  const box = (await graph.boundingBox())!
  // The Lights region (50-75 %) dragged up: the readout names it and its value.
  await page.mouse.move(box.x + box.width * 0.62, box.y + box.height * 0.5)
  await page.mouse.down()
  await page.mouse.move(box.x + box.width * 0.62, box.y + box.height * 0.4, { steps: 4 })
  await expect(page.getByText(/^Lights \+\d+$/)).toBeVisible()
  await page.mouse.up()
  const lights = graph.getByRole("slider", { name: "Lights", exact: true })
  await expect.poll(async () => Number(await lights.getAttribute("aria-valuenow"))).toBeGreaterThan(0)

  // The region edges are one track with three handles; arrows move one, kept 5 % from its neighbours.
  const edges = page.getByRole("group", { name: "Region edges" })
  await expect(edges.getByRole("slider")).toHaveCount(3)
  const mid = edges.getByRole("slider", { name: "Midtone split" })
  await mid.focus()
  await page.keyboard.press("Shift+ArrowRight")
  await expect(mid).toHaveAttribute("aria-valuenow", "60")
  await page.keyboard.press("End")
  await expect(mid).toHaveAttribute("aria-valuenow", "70")
  // No AdjustRow sliders for the regions or edges outside the graph and the track.
  await expect(page.getByRole("textbox", { name: "Lights value", exact: true })).toHaveCount(0)
  await expect(page.getByRole("textbox", { name: "Shadow split value", exact: true })).toHaveCount(0)
})

test.describe("phone", () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true })

  test("Curve mode: the graph over the photo, the Curve bar, channel buttons, Done", async ({ page }) => {
    test.setTimeout(120_000)
    await createProjectWithPhoto(page, "tone-phone")
    await page.getByRole("gridcell").first().click()
    await page.getByRole("application", { name: "Image viewer" }).waitFor({ timeout: 60_000 })
    await page.getByRole("button", { name: "Edit", exact: true }).first().click()
    await page.getByRole("button", { name: "Curve", exact: true }).click()

    // The sheet and the bottom bar give way to the Curve bar; the graph is drawn over the photo.
    await expect(page.getByRole("region", { name: "Adjustments" })).toHaveCount(0)
    await expect(page.getByRole("button", { name: "Masks", exact: true })).toHaveCount(0)
    const graph = page.getByRole("group", { name: "RGB curve" })
    const box = (await graph.boundingBox())!
    expect(box.width).toBeGreaterThan(300)
    expect(Math.abs(box.width - box.height)).toBeLessThan(2)
    await expect(page.getByRole("button", { name: "RGB", exact: true })).toHaveAttribute("aria-pressed", "true")

    // A drag adds a point; Red switches the graph; the reset is for the shown mode only.
    await page.mouse.move(box.x + box.width * 0.5, box.y + box.height * 0.5)
    await page.mouse.down()
    await page.mouse.move(box.x + box.width * 0.5, box.y + box.height * 0.35, { steps: 4 })
    await page.mouse.up()
    await expect(graph.getByRole("slider")).toHaveCount(3)
    await page.getByRole("button", { name: "Red", exact: true }).click()
    await expect(page.getByRole("group", { name: "Red curve" })).toBeVisible()
    await expect(page.getByRole("button", { name: "Reset Red" })).toBeDisabled()
    await page.getByRole("button", { name: "Parametric", exact: true }).click()
    await expect(page.getByRole("group", { name: "Region edges" })).toBeVisible()

    // Done brings back the Light panel, with the Curve button marked as edited.
    await page.getByRole("button", { name: "Done" }).click()
    await expect(page.getByRole("button", { name: "Curve (edited)" })).toBeVisible()
    await expect(page.getByRole("group", { name: "RGB curve" })).toHaveCount(0)
  })
})
