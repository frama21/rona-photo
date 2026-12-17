/**
 * Post-deploy RAW smoke (SRS-NFR-019, TC-158): after a deploy, confirm LibRaw actually decodes on the
 * live host — cross-origin isolation and worker/WASM MIME types are host-configuration-dependent, so
 * this is the one check `scripts/verify-deployment.ts`'s plain HTTP requests can't make (it needs a
 * real browser). Points at `DEPLOY_URL` (the production URL just published), not `bun run preview`.
 */
import { test, expect } from "@playwright/test"
import { fileURLToPath } from "node:url"

const DEPLOY_URL = process.env.DEPLOY_URL
test.skip(!DEPLOY_URL, "DEPLOY_URL not set — this spec only runs as a post-deploy check") // NOSONAR: conditional skip with its reason
test.use({ baseURL: DEPLOY_URL })

const RAW = fileURLToPath(new URL("../fixtures/raw/lx7.rw2", import.meta.url))

test("a real RAW file imports and decodes on the deployed site", async ({ page }) => {
  test.setTimeout(120_000)

  await page.goto("/")
  const isolated = await page.evaluate(() => window.crossOriginIsolated)
  expect(isolated).toBe(true)

  await page.getByRole("button", { name: /new project/i }).click()
  await page.getByRole("textbox").first().fill("deploy-smoke")
  await page.getByRole("button", { name: "Create" }).click()
  await page.waitForSelector('input[type="file"]', { state: "attached" })

  await page.locator('input[type="file"]').setInputFiles(RAW)
  await page
    .getByRole("button", { name: /^Import( \d+)?/ })
    .last()
    .click()
  const photo = page.getByRole("gridcell", { name: /lx7\.rw2/i })
  await photo.waitFor({ timeout: 60_000 })

  await photo.dblclick()
  await page.getByRole("application", { name: "Image viewer" }).waitFor({ timeout: 60_000 })
  await expect(page.getByText(/could not be decoded|not supported/i)).toHaveCount(0)
})
