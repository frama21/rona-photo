import { test, expect } from "@playwright/test"
import { fileURLToPath } from "node:url"

test.use({ baseURL: `http://localhost:${process.env.E2E_PORT ?? 4174}` }) // production build

const RAW = fileURLToPath(new URL("../fixtures/raw/lx7.rw2", import.meta.url))

/**
 * Cold open of a RAW (ADR-0050): click → the camera preview (view-only), click → editable (the half-size decode is in)
 * and click → the AHD decode in. A Data
 * Saver profile (a phone's) switches the warm-up off, so the first open really is cold. Uses the committed Panasonic LX7
 * fixture, which is small: a large CR2 or a phone DNG should show a bigger gap. Numbers land in the annotations.
 */
for (const rate of [1, 4]) {
  test(`cold RAW open at CPU x${rate}: the preview is up first, editable before the AHD decode lands`, async ({
    page
  }) => {
    test.setTimeout(240_000)
    await page.addInitScript(() =>
      Object.defineProperty(navigator, "connection", {
        value: { saveData: true, addEventListener() {} },
        configurable: true
      })
    )
    await page.goto("/")
    await page.getByRole("button", { name: /new project/i }).click()
    await page.getByRole("textbox").first().fill("cold-open")
    await page.getByRole("button", { name: "Create" }).click()
    await page.waitForSelector('input[type="file"]', { state: "attached" })
    await page.locator('input[type="file"]').setInputFiles(RAW)
    await page
      .getByRole("button", { name: /^Import( \d+)?/ })
      .last()
      .click()
    await page.getByRole("gridcell").first().waitFor({ timeout: 60_000 })
    await expect(page.getByText(/Importing/)).toHaveCount(0, { timeout: 120_000 })
    if (rate > 1) await (await page.context().newCDPSession(page)).send("Emulation.setCPUThrottlingRate", { rate })

    const t0 = Date.now()
    await page.getByRole("gridcell").first().dblclick()
    await page.getByRole("application", { name: "Image viewer" }).waitFor({ timeout: 60_000 })
    await expect(page.getByText("Loading image…")).toHaveCount(0, { timeout: 120_000 })
    const shown = Date.now() - t0
    const preview = page.getByText("Preview — loading the RAW…")
    const sawPreview = (await preview.count()) > 0
    await expect(preview).toHaveCount(0, { timeout: 120_000 }) // the half-size decode is in: editable
    const editable = Date.now() - t0
    await expect(page.getByText("Refining…")).toHaveCount(0, { timeout: 120_000 })
    const final = Date.now() - t0

    test.info().annotations.push({
      type: "cold-open-ms",
      description: `shown=${shown} editable=${editable} final=${final}`
    })
    expect(sawPreview, "a cold RAW opens on its camera preview").toBe(true)
    expect(shown).toBeLessThanOrEqual(editable)
    expect(editable).toBeLessThan(final)
  })
}
