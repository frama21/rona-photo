/**
 * Three-step RAW open (ADR-0050): a cold RAW shows its camera preview view-only, becomes editable on the half-size
 * decode, and the AHD decode then replaces the pixels underneath without touching the edit. A phone-like profile (Data
 * Saver) switches the background warm-up off, so the first open is cold. Uses the committed Panasonic LX7 fixture; runs
 * on SwiftShader like the other flows.
 */
import { test, expect } from "@playwright/test"
import { fileURLToPath } from "node:url"

const RAW = fileURLToPath(new URL("../../../../../e2e/fixtures/raw/lx7.rw2", import.meta.url))

test("a cold RAW is view-only on its preview, editable on the half-size decode, and the edit survives the AHD swap", async ({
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

  // Step 1: the camera preview is on screen and the note says so; the panel is not editable yet.
  const note = page.getByText("Preview — loading the RAW…")
  const exposure = page.getByRole("slider", { name: "Exposure", exact: true })
  await expect(note).toBeVisible({ timeout: 60_000 })
  await expect(page.locator("aside[inert]")).toHaveCount(1)

  // Step 2: the half-size source lands: editing opens up while "Refining…" shows.
  await expect(page.locator("aside[inert]")).toHaveCount(0, { timeout: 60_000 })
  await exposure.focus()
  for (let i = 0; i < 5; i++) await page.keyboard.press("ArrowRight")
  const edited = await exposure.getAttribute("aria-valuenow")
  expect(Number(edited)).toBeGreaterThan(0)

  // Step 3: the AHD decode lands, the notes go, and the edit is exactly as it was.
  await expect(page.getByText(/Refining…|Preview — loading the RAW…/)).toHaveCount(0, { timeout: 120_000 })
  await expect(exposure).toHaveAttribute("aria-valuenow", edited!)
  await expect(page.getByRole("button", { name: "Undo" })).toBeEnabled()
  await expect(page.getByText(/could not be decoded|not supported/i)).toHaveCount(0)
})
