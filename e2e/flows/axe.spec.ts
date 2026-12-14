/** axe-core on every screen and dialog state: zero critical or serious violations (SRS-NFR-024, TC-074). */
import { test, expect, type Page } from "@playwright/test"
import AxeBuilder from "@axe-core/playwright"
import { createProjectWithPhoto } from "./helpers"

/**
 * Waits until no finite animation or transition is running (sampling a dialog or toast mid-fade blends its colours and
 * reports contrast that no one ever sees).
 * @param page - The page.
 */
async function settle(page: Page): Promise<void> {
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

/**
 * Runs axe on a settled page. Something can still start fading while axe walks the page (a toast reaching the end of its
 * time), so when any animation or transition began during the run its result is discarded and the run is repeated.
 * @param page - The page.
 * @param exclude - A selector axe leaves out.
 * @returns The violations of the first run that nothing animated under.
 */
async function analyzeSettled(page: Page, exclude?: string) {
  await page.evaluate(() => {
    const w = window as unknown as { __axeAnimStarts?: number }
    if (w.__axeAnimStarts !== undefined) return
    w.__axeAnimStarts = 0
    for (const type of ["transitionrun", "animationstart"]) {
      document.addEventListener(type, () => (w.__axeAnimStarts = (w.__axeAnimStarts ?? 0) + 1), true)
    }
  })
  for (let attempt = 0; ; attempt++) {
    await settle(page)
    await page.evaluate(() => ((window as unknown as { __axeAnimStarts: number }).__axeAnimStarts = 0))
    const builder = new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"])
    if (exclude) builder.exclude(exclude)
    const { violations } = await builder.analyze()
    const started = await page.evaluate(() => (window as unknown as { __axeAnimStarts: number }).__axeAnimStarts)
    if (started === 0 || attempt >= 3) return violations
  }
}

async function expectClean(page: Page, state: string, exclude?: string): Promise<void> {
  const violations = await analyzeSettled(page, exclude)
  const bad = violations
    .filter(v => v.impact === "critical" || v.impact === "serious")
    .map(
      v =>
        `${v.id} (${v.impact}): ${v.nodes
          .slice(0, 6)
          .map(
            n =>
              n.target.join(" ") +
              " <" +
              n.html.slice(0, 110) +
              " " +
              (n.any[0]?.message ?? "").slice(0, 140) +
              ">"
          )
          .join(" | ")}`
    )
  expect(bad, `axe violations on ${state}`).toEqual([])
}

for (const [size, viewport] of [
  ["desktop", { width: 1280, height: 720 }],
  ["phone", { width: 390, height: 844 }]
] as const) {
  for (const theme of ["light", "dark"] as const) {
    test.describe(`axe, ${size}, ${theme} theme`, () => {
      test.use({ colorScheme: theme, viewport })

      test("Welcome, Help and Settings", async ({ page }) => {
        await page.goto("/")
        await expect(page.getByRole("button", { name: /^New project/ })).toBeVisible()
        await expectClean(page, "Welcome")

        await page.getByRole("button", { name: "Help", exact: true }).click()
        await expect(page.getByRole("menu")).toBeVisible()
        await expectClean(page, "Help menu")
        // Keyboard shortcuts are desktop-only (hidden on phones and touch tablets, Welcome's Help menu).
        if (size === "desktop") {
          await page.getByRole("menuitem", { name: "Keyboard shortcuts" }).click()
          await expect(page.getByRole("dialog")).toBeVisible()
          await expectClean(page, "Help dialog")
        }
        await page.keyboard.press("Escape")

        await page.getByRole("button", { name: "Settings", exact: true }).click()
        const dialog = page.getByRole("dialog", { name: "Settings" })
        await expect(dialog).toBeVisible()
        await expectClean(page, "Settings ▸ default section")
        for (const section of ["About", "Appearance", "Performance", "Storage", "Changelog"]) {
          const item = dialog.getByRole("button", { name: section })
          if (await item.count()) {
            await item.first().click()
            await expectClean(page, `Settings ▸ ${section}`)
          }
        }
      })

      test("Library, Export, Import and Develop", async ({ page }) => {
        test.setTimeout(180_000)
        await createProjectWithPhoto(page, `axe-${theme}`)
        await expectClean(page, "Library")

        await page.getByRole("button", { name: "Export", exact: true }).first().click()
        await expect(page.getByRole("dialog")).toBeVisible()
        await expectClean(page, "Export dialog")
        await page.keyboard.press("Escape")

        await page.getByRole("gridcell").first().dblclick()
        await page.getByRole("application", { name: "Image viewer" }).waitFor({ timeout: 60_000 })
        await expectClean(page, "Develop")
        if (size === "desktop") {
          await page
            .getByRole("toolbar", { name: /Tools|Alat/ })
            .getByRole("button", { name: /Crop/ })
            .click()
          await expect(page.getByRole("button", { name: "Resize crop, right edge" })).toBeVisible()
          // Handles on the frame's edge are clipped by the viewer; the numeric fields are the equivalent control (WCAG 2.5.8).
          await expectClean(page, "Develop with the crop tool", '[aria-label^="Resize crop"]')
        }
      })

      test("Import dialog, Compare and the seeded grid", async ({ page }) => {
        test.setTimeout(240_000)
        await page.goto("/")
        await page.getByRole("button", { name: /new project/i }).click()
        await page.getByRole("textbox").first().fill(`axe2-${theme}`)
        await page.getByRole("button", { name: "Create" }).click()
        await expect(page.getByRole("dialog")).toBeVisible()
        await expectClean(page, "Import dialog")
        await page.getByRole("button", { name: "Close" }).click()

        await page.getByRole("button", { name: "Settings", exact: true }).click()
        await page.getByRole("tab", { name: "Performance" }).click()
        await page.getByLabel("Number of demo photos to seed").fill("6")
        await page.getByRole("button", { name: "Seed demo catalog" }).click()
        await expect(page.getByText("Seeded 6 demo photos")).toBeVisible({ timeout: 90_000 })
        await page.keyboard.press("Escape")

        // Compare is a desktop/tablet arrangement (UI/UX §5.1); the phone reaches it through a different surface.
        if (size === "phone") return
        const photos = page.getByRole("grid", { name: "Photo grid" }).getByRole("gridcell")
        await photos.nth(0).click()
        await photos.nth(1).click({ modifiers: ["Shift"] })
        await page.getByRole("button", { name: /^Compare view/ }).click()
        await expect(page.getByText(/Survey|Compare/).first()).toBeVisible()
        await expectClean(page, "Compare")
      })
    })
  }
}
