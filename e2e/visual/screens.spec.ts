/**
 * Visual baselines per breakpoint × theme × locale for the primary screens (SRS-NFR-025, TC-153). Software GL keeps
 * renders deterministic (ADR-0009); animations are frozen and fonts awaited before every shot.
 */
import { test, expect, type Page } from "@playwright/test"

const WIDTHS = [
  ["desktop", 1440, 900],
  ["tablet", 768, 1024],
  ["phone", 390, 844]
] as const
const LOCALES = [
  ["en", "en-US"],
  ["id", "id-ID"]
] as const

/** New OPFS project with one generated photo, in either language (the flow helper is English-only). */
async function createProject(page: Page): Promise<void> {
  await page.goto("/")
  await page.getByRole("button", { name: /new project|proyek baru/i }).click()
  await page.getByRole("textbox").first().fill("visual")
  await page.getByRole("button", { name: /^(Create|Buat)$/ }).click()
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
    dt.items.add(new File([blob], "flow.jpg", { type: "image/jpeg", lastModified: 1_700_000_000_000 }))
    const input = document.querySelector('input[type="file"]') as HTMLInputElement
    input.files = dt.files
    input.dispatchEvent(new Event("change", { bubbles: true }))
  })
  await page
    .getByRole("button", { name: /^(Import|Impor)( \d+)?/ })
    .last()
    .click()
  await page.getByRole("gridcell").first().waitFor({ timeout: 60_000 })
}

async function settle(page: Page): Promise<void> {
  await page.evaluate(() => document.fonts.ready)
  await page.waitForFunction(() =>
    document.getAnimations().every(
      // A scroll-driven animation (the scroll-fade edges) runs for as long as its scroller exists: it never settles.
      a =>
        a.timeline !== document.timeline ||
        a.effect?.getComputedTiming().iterations === Infinity ||
        a.playState !== "running"
    )
  )
}

async function shot(page: Page, name: string): Promise<void> {
  // A mouse double-click (how the spec opens Develop) selects text; on a touch viewport the selection lands on the
  // toolbar labels. It is a test artefact, not UI, so it must not end up in a baseline.
  await page.evaluate(() => window.getSelection()?.removeAllRanges())
  await settle(page)
  // A toast may or may not be on screen depending on timing, so a mask could not cover it reliably: hide it.
  await page.addStyleTag({ content: '[role="status"][aria-live] { visibility: hidden !important; }' })
  await expect(page).toHaveScreenshot(`${name}.png`, {
    animations: "disabled",
    caret: "hide",
    maxDiffPixelRatio: 0.002,
    // The photo viewer canvas is GPU output; the golden suite owns its pixels.
    // The histogram (computed after the preview decodes) are timing-dependent.
    mask: [page.locator("canvas"), page.getByRole("group", { name: /histogram/i })]
  })
}

for (const [size, width, height] of WIDTHS) {
  for (const theme of ["light", "dark"] as const) {
    for (const [lang, browserLocale] of LOCALES) {
      test.describe(`${size} ${theme} ${lang}`, () => {
        test.use({ viewport: { width, height }, colorScheme: theme, locale: browserLocale })

        test("Welcome and Settings", async ({ page }) => {
          await page.goto("/")
          await expect(page.locator("html")).toHaveAttribute("lang", lang)
          await expect(page.getByRole("main").or(page.locator("body")).first()).toBeVisible()
          await shot(page, `welcome-${size}-${theme}-${lang}`)
          await page.getByRole("button", { name: lang === "id" ? "Pengaturan" : "Settings", exact: true }).click()
          await expect(page.getByRole("dialog")).toBeVisible()
          await shot(page, `settings-${size}-${theme}-${lang}`)
        })

        test("Library, Export and Develop", async ({ page }) => {
          test.setTimeout(180_000)
          await createProject(page)
          await shot(page, `library-${size}-${theme}-${lang}`)
          await page.getByRole("button", { name: lang === "id" ? "Ekspor" : "Export" }).click()
          await expect(page.getByRole("dialog")).toBeVisible()
          await shot(page, `export-${size}-${theme}-${lang}`)
          await page.keyboard.press("Escape")
          await page.getByRole("gridcell").first().dblclick()
          await page.getByRole("application").first().waitFor({ timeout: 60_000 })
          await shot(page, `develop-${size}-${theme}-${lang}`)
        })
      })
    }
  }
}
