/**
 * Two-stage RAW open (ADR-0030): a cold RAW is edited from its camera preview at once, and the real decode replaces the
 * pixels underneath without touching the edit. A phone-like profile (Data Saver) switches the background warm-up off,
 * so the first open is cold. Uses the committed Panasonic LX7 fixture; runs on SwiftShader like the other flows.
 */
import { test, expect } from "@playwright/test"
import { fileURLToPath } from "node:url"

const RAW = fileURLToPath(new URL("../fixtures/raw/lx7.rw2", import.meta.url))

test("a cold RAW can be edited from its preview, and the edit survives the swap to the real decode", async ({
  page
}) => {
  test.setTimeout(180_000)
  await page.addInitScript(() =>
    Object.defineProperty(navigator, "connection", {
      value: { saveData: true, addEventListener() {} },
      configurable: true
    })
  )
  await page.goto("/")
  await page.getByRole("button", { name: /new project/i }).click()
  await page.getByRole("textbox").first().fill("raw-preview")
  await page.getByRole("button", { name: "Create" }).click()
  await page.waitForSelector('input[type="file"]', { state: "attached" })
  await page.locator('input[type="file"]').setInputFiles(RAW)
  await page
    .getByRole("button", { name: /^Import( \d+)?/ })
    .last()
    .click()
  const photo = page.getByRole("gridcell", { name: /lx7\.rw2/i })
  await photo.waitFor({ timeout: 90_000 })
  await expect(page.getByText(/Importing/)).toHaveCount(0, { timeout: 120_000 })
  await photo.dblclick()

  // Stage 1: the photo is on screen and editable while the RAW still decodes; the note says so.
  const note = page.getByText("Preview — loading the RAW…")
  await expect(note).toBeVisible({ timeout: 60_000 })
  const exposure = page.getByRole("slider", { name: "Exposure", exact: true })
  await exposure.focus()
  for (let i = 0; i < 5; i++) await page.keyboard.press("ArrowRight")
  const edited = await exposure.getAttribute("aria-valuenow")
  expect(Number(edited)).toBeGreaterThan(0)

  // Stage 2: the real decode lands, the note goes, and the edit is exactly as it was.
  await expect(note).toHaveCount(0, { timeout: 120_000 })
  await expect(exposure).toHaveAttribute("aria-valuenow", edited!)
  await expect(page.getByRole("button", { name: "Undo" })).toBeEnabled()
  await expect(page.getByText(/could not be decoded|not supported/i)).toHaveCount(0)
})
