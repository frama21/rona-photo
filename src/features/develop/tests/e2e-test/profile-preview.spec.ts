/**
 * Profile previews (ADR-0030): on desktop hovering (or focusing) a profile shows the open photo with that profile, at the
 * current Amount, and never makes a history step; on a phone every tile of the Profile strip is the photo with its own
 * profile. Uses the committed Panasonic LX7 fixture on SwiftShader like the other flows.
 */
import { test, expect, type Page } from "@playwright/test"
import { fileURLToPath } from "node:url"
import { imageDeltaE } from "../../../../test/support/delta-e"

const RAW = fileURLToPath(new URL("../../../../../e2e/fixtures/raw/lx7.rw2", import.meta.url))
const PROFILES = ["RONA Color", "RONA Neutral", "Linear"]

/**
 * A profile's button: by its name, or that name with the ", matched to camera" note (ADR-0032).
 * @param page - The page.
 * @param name - The profile's name.
 * @returns The locator.
 */
function profileButton(page: Page, name: string) {
  return page.getByRole("button", { name: new RegExp(`^${name}(, matched to camera)?$`) })
}

/**
 * Decodes an <img> source in the page to 160 × 107 RGBA.
 * @param page - The page.
 * @param src - The image URL.
 * @returns The pixels.
 */
async function pixelsOf(page: Page, src: string): Promise<number[]> {
  return page.evaluate(async url => {
    const img = new Image()
    img.src = url
    await img.decode()
    const c = document.createElement("canvas")
    c.width = 160
    c.height = 107
    const ctx = c.getContext("2d", { willReadFrequently: true })!
    ctx.drawImage(img, 0, 0, 160, 107)
    return Array.from(ctx.getImageData(0, 0, 160, 107).data)
  }, src)
}

/**
 * Imports the fixture into a new project and opens it in Develop.
 * @param page - The page.
 * @param name - The project name.
 */
async function openRaw(page: Page, name: string): Promise<void> {
  await page.goto("/")
  await page.getByRole("button", { name: /new project/i }).click()
  await page.getByRole("textbox").first().fill(name)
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
}

test("desktop: hovering or focusing a profile previews the photo with it, and adds no history step", async ({
  page
}) => {
  test.setTimeout(240_000)
  await openRaw(page, "profile-hover")
  await page.getByRole("button", { name: "Profile", exact: true }).first().click()
  const profile = (name: string) => profileButton(page, name)
  await profile("RONA Color").waitFor({ timeout: 90_000 })
  await expect(profile("RONA Color")).toHaveAttribute("aria-current", "true") // the active profile is marked

  const previewSrc = async (): Promise<string> => {
    await expect(page.getByText("Rendering preview…")).toHaveCount(0, { timeout: 60_000 })
    return (await page.locator("div.aspect-3\\/2 img").getAttribute("src")) ?? ""
  }

  await profile("RONA Neutral").hover()
  const neutral = await pixelsOf(page, await previewSrc())
  await profile("Linear").hover()
  const linear = await pixelsOf(page, await previewSrc())
  // Before the fix every profile rendered the same picture (ΔE 0): now each one shows its own look.
  expect(imageDeltaE(neutral, linear).mean).toBeGreaterThan(1)

  // Keyboard focus shows the same preview as hover.
  await page.mouse.move(0, 0)
  await profile("RONA Neutral").focus()
  const focused = await pixelsOf(page, await previewSrc())
  expect(imageDeltaE(focused, neutral).mean).toBeLessThan(0.5)

  // Leaving reverts to the idle hint, nothing was applied, and no history step was created.
  await page.getByRole("heading").first().hover()
  await page.locator("body").click({ position: { x: 5, y: 5 } })
  await expect(profile("RONA Color")).toHaveAttribute("aria-current", "true")
  await page.getByRole("tab", { name: "History" }).click()
  await expect(page.getByRole("button", { name: /^Profile RONA/ })).toHaveCount(0)
})

test.describe("phone", () => {
  test.use({ viewport: { width: 393, height: 852 }, hasTouch: true, isMobile: true })

  test("every tile of the Profile strip is the photo with its own profile", async ({ page }) => {
    test.setTimeout(240_000)
    await openRaw(page, "profile-strip")
    await page.getByRole("button", { name: "Edit", exact: true }).click()
    await page.getByRole("button", { name: "Profile", exact: true }).first().click()
    const tile = (name: string) => profileButton(page, name)
    await tile("RONA Color").waitFor({ timeout: 90_000 })
    const urls: string[] = []
    for (const name of PROFILES) {
      const img = tile(name).locator("img")
      await expect(img).toBeVisible({ timeout: 60_000 })
      urls.push((await img.getAttribute("src")) ?? "")
    }
    const px = await Promise.all(urls.map(u => pixelsOf(page, u)))
    expect(imageDeltaE(px[0], px[1]).mean).toBeGreaterThan(1)
    expect(imageDeltaE(px[0], px[2]).mean).toBeGreaterThan(1)
    await expect(tile("RONA Color")).toHaveAttribute("aria-pressed", "true")
  })
})
