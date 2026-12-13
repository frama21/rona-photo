/**
 * RAW Process Version 2 journey (ADR-0022…0024): import a real RAW -> open in Develop -> it renders through PV2
 * with the RONA Color profile -> switch profile (one undo step) -> edit -> export a JPEG. Uses the committed
 * Panasonic LX7 fixture; runs on SwiftShader like the other flows.
 */
import { test, expect } from "@playwright/test"
import { fileURLToPath } from "node:url"

const RAW = fileURLToPath(new URL("../fixtures/raw/lx7.rw2", import.meta.url))

test("RAW: import -> Develop (PV2) -> change profile -> edit -> export", async ({ page }) => {
  test.setTimeout(180_000)
  const errors: string[] = []
  page.on("pageerror", e => errors.push(e.message))
  await page.goto("/")
  expect(await page.evaluate(() => window.crossOriginIsolated)).toBe(true)

  await page.getByRole("button", { name: /new project/i }).click()
  await page.getByRole("textbox").first().fill("raw-pv2")
  await page.getByRole("button", { name: "Create" }).click()
  await page.waitForSelector('input[type="file"]', { state: "attached" })
  await page.locator('input[type="file"]').setInputFiles(RAW)
  await page
    .getByRole("button", { name: /^Import( \d+)?/ })
    .last()
    .click()

  const photo = page.getByRole("gridcell", { name: /lx7\.rw2/i })
  await photo.waitFor({ timeout: 90_000 })
  await photo.dblclick()

  // PV2: Edit ▸ Profile lists the profiles only for RAW and starts on RONA Color.
  await page.getByRole("button", { name: "Profile", exact: true }).first().click()
  // The default profile reads "… · matched to camera" once its photo match is in (ADR-0032).
  const profile = (name: string) =>
    page.getByRole("button", { name: new RegExp(`^${name}(, matched to camera)?$`) })
  await profile("RONA Color").waitFor({ timeout: 90_000 })
  await expect(profile("RONA Color")).toHaveAttribute("aria-current", "true")

  const canvasShot = () => page.locator('[aria-label="Image viewer"] canvas').first().screenshot()
  const untouched = await expect
    .poll(async () => (await canvasShot()).length, { timeout: 60_000 })
    .toBeGreaterThan(2000)
    .then(canvasShot)

  await profile("RONA Neutral").click()
  await expect(profile("RONA Neutral")).toHaveAttribute("aria-current", "true")
  await expect
    .poll(async () => !(await canvasShot()).equals(untouched), {
      timeout: 15_000,
      message: "profile changes the render"
    })
    .toBe(true)
  await page.getByRole("tab", { name: "History" }).click() // Info is the default left tab
  await expect(page.getByRole("button", { name: /^Profile RONA Neutral/ })).toBeVisible()

  await page.getByRole("button", { name: "Light", exact: true }).first().click()
  const exposure = page.getByRole("slider", { name: "Exposure", exact: true })
  await exposure.focus()
  for (let i = 0; i < 10; i++) await page.keyboard.press("ArrowRight")
  expect(Number(await exposure.getAttribute("aria-valuenow"))).toBeGreaterThan(0)

  await page.getByRole("button", { name: "Export", exact: true }).first().click()
  const dialog = page.getByRole("dialog")
  await dialog.waitFor()
  await dialog.getByRole("button", { name: /download/i }).click()
  const download = page.waitForEvent("download", { timeout: 120_000 })
  await dialog
    .getByRole("button", { name: /^Export/ })
    .last()
    .click()
  expect((await download).suggestedFilename()).toMatch(/\.jpe?g$/i)
  expect(errors).toEqual([])
})
