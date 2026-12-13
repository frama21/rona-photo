/** Adjustment sliders (WP-2.4, SRS-CTL-001…008): keyboard, Escape-to-cancel, typed values, reset — in a real browser. */
import { test, expect } from "@playwright/test"
import { createProjectWithPhoto } from "../../../../../e2e/flows/helpers"

test("Exposure: keys, Shift+key, typed value, Escape mid-drag and reset", async ({ page }) => {
  test.setTimeout(120_000)
  await createProjectWithPhoto(page, "sliders")
  await page.getByRole("gridcell").first().dblclick()
  await page.getByRole("application", { name: "Image viewer" }).waitFor({ timeout: 60_000 })
  const slider = page.getByRole("slider", { name: "Exposure", exact: true })
  const field = page.getByRole("textbox", { name: "Exposure value" })
  await expect(slider).toHaveAttribute("aria-valuenow", "0")
  await expect(slider).toHaveAttribute("aria-valuetext", "0.00 EV")

  // keyboard: one step, then Shift = ×10
  await slider.focus()
  await page.keyboard.press("ArrowRight")
  await expect(slider).toHaveAttribute("aria-valuenow", "0.01")
  await page.keyboard.press("Shift+ArrowRight")
  await expect(slider).toHaveAttribute("aria-valuenow", "0.11")
  await page.keyboard.press("End")
  await expect(slider).toHaveAttribute("aria-valuenow", "5")
  await page.keyboard.press("Home")
  await expect(slider).toHaveAttribute("aria-valuenow", "-5")

  // typed value mirrors the slider; Enter commits
  await field.click()
  await field.fill("1.5")
  await page.keyboard.press("Enter")
  await expect(slider).toHaveAttribute("aria-valuenow", "1.5")
  await expect(slider).toHaveAttribute("aria-valuetext", "+1.50 EV")

  // Escape during a drag restores the pre-drag value
  const box = (await slider.boundingBox())!
  await page.mouse.move(box.x + box.width * 0.5, box.y + box.height / 2)
  await page.mouse.down()
  await page.mouse.move(box.x + box.width * 0.9, box.y + box.height / 2, { steps: 5 })
  await expect.poll(async () => Number(await slider.getAttribute("aria-valuenow"))).toBeGreaterThan(3)
  await page.keyboard.press("Escape")
  await page.mouse.up()
  await expect(slider).toHaveAttribute("aria-valuenow", "1.5")

  // the reset control is visible and restores the default (a double-click on the row does too)
  const reset = page.getByRole("button", { name: "Reset Exposure", exact: true })
  await expect(reset).toBeEnabled()
  await reset.click()
  await expect(slider).toHaveAttribute("aria-valuenow", "0")
  await expect(reset).toBeDisabled()
})

test("histogram: text summary and keyboard-operable tonal zones drive the same values", async ({ page }) => {
  test.setTimeout(120_000)
  await createProjectWithPhoto(page, "histogram")
  await page.getByRole("gridcell").first().dblclick()
  await page.getByRole("application", { name: "Image viewer" }).waitFor({ timeout: 60_000 })

  const histogram = page.getByRole("group", { name: "Histogram" }).first()
  await expect(histogram).toBeVisible()
  // the summary is exposed as the group's description once a histogram has been sampled
  await expect(histogram.locator("p.sr-only")).toContainText(/Mostly (shadows|midtones|highlights); .*clip/i, {
    timeout: 30_000
  })

  const zone = page.getByRole("slider", { name: "Exposure (histogram zone)" }).first()
  const panel = page.getByRole("slider", { name: "Exposure", exact: true })
  await zone.focus()
  await page.keyboard.press("Shift+ArrowRight")
  await expect(panel).toHaveAttribute("aria-valuenow", "0.1")
  await page.keyboard.press("Escape") // nothing to cancel once the key run ended: value stays
  await expect(panel).toHaveAttribute("aria-valuenow", "0.1")
  await expect(page.getByRole("status").filter({ hasText: "Exposure +0.10 EV" })).toBeVisible()
})
