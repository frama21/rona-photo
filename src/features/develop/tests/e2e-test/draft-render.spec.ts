/** Draft render: while a Develop slider is dragged the canvas has about half the pixels; on release it is full again. */
import { test, expect } from "@playwright/test"

test("Slider drag renders a half-size draft, release restores the full canvas", async ({ page }) => {
  test.setTimeout(120_000)
  await page.goto("/")
  await page.getByRole("button", { name: /new project/i }).click()
  await page.getByRole("textbox").first().fill("draft-render")
  await page.getByRole("button", { name: "Create" }).click()
  await page.waitForSelector('input[type="file"]', { state: "attached" })
  // A photo above the 1280 px draft threshold (the shared flow's 1200 px photo is too small to draft).
  await page.evaluate(async () => {
    const c = new OffscreenCanvas(4000, 2667)
    const ctx = c.getContext("2d")!
    const g = ctx.createLinearGradient(0, 0, 4000, 2667)
    g.addColorStop(0, "#284")
    g.addColorStop(1, "#c93")
    ctx.fillStyle = g
    ctx.fillRect(0, 0, 4000, 2667)
    const blob = await c.convertToBlob({ type: "image/jpeg", quality: 0.8 })
    const dt = new DataTransfer()
    dt.items.add(new File([blob], "big.jpg", { type: "image/jpeg" }))
    const input = document.querySelector('input[type="file"]') as HTMLInputElement
    input.files = dt.files
    input.dispatchEvent(new Event("change", { bubbles: true }))
  })
  await page
    .getByRole("button", { name: /^Import( \d+)?/ })
    .last()
    .click()
  await page.getByRole("gridcell").first().waitFor({ timeout: 60_000 })
  await page.getByRole("gridcell").first().dblclick()
  await page.getByRole("application", { name: "Image viewer" }).waitFor({ timeout: 60_000 })

  const canvas = page.getByRole("application", { name: "Image viewer" }).locator("canvas").first()
  const backingWidth = () => canvas.evaluate(c => (c as HTMLCanvasElement).width)
  await expect.poll(backingWidth).toBeGreaterThan(1280)
  const full = await backingWidth()

  const slider = page.getByRole("slider", { name: "Exposure", exact: true })
  const thumb = (await slider.boundingBox())!
  await page.mouse.move(thumb.x + thumb.width / 2, thumb.y + thumb.height / 2)
  await page.mouse.down()
  await page.mouse.move(thumb.x + thumb.width / 2 + 40, thumb.y + thumb.height / 2, { steps: 8 })
  await expect.poll(backingWidth).toBeLessThan(full * 0.6)
  expect(await backingWidth()).toBeGreaterThan(full * 0.4)
  await page.mouse.up()
  await expect.poll(backingWidth).toBe(full)
  expect(Number(await slider.getAttribute("aria-valuenow"))).not.toBe(0)
})
