/** In-repo virtualisation (WP-1.7, SRS-LIB-001..003): bounded DOM at thousands of photos, scroll, filmstrip, restore. */
import { test, expect, type Page } from "@playwright/test"

async function seed(page: Page, count: number) {
  await page.goto("/")
  await page.getByRole("button", { name: /new project/i }).click()
  await page.getByRole("textbox").first().fill("virtual")
  await page.getByRole("button", { name: "Create" }).click()
  await page.getByRole("button", { name: "Close" }).click()
  await page.getByRole("button", { name: "More actions" }).click()
  await page.getByRole("menuitem", { name: /settings/i }).click()
  await page.getByRole("button", { name: "Performance" }).click()
  await page.getByLabel("Number of demo photos to seed").fill(String(count))
  await page.getByRole("button", { name: "Seed demo catalog" }).click()
  await expect(page.getByText(`Seeded ${count.toLocaleString()} demo photos`)).toBeVisible({ timeout: 90_000 })
  await page.keyboard.press("Escape")
}

const grid = (page: Page) => page.getByRole("listbox", { name: "Photo grid" })
const scroller = (page: Page) => grid(page).locator("xpath=..")

test("grid renders a bounded number of nodes, scrolls to the end and restores the position", async ({ page }) => {
  test.setTimeout(180_000)
  await seed(page, 3000)
  await expect(grid(page)).toBeVisible()

  const nodes = () => grid(page).getByRole("option").count()
  expect(await nodes()).toBeGreaterThan(0)
  expect(await nodes()).toBeLessThanOrEqual(150) // 3,000 photos, only the window (+ overscan) is in the DOM

  await scroller(page).evaluate(el => (el.scrollTop = el.scrollHeight))
  await expect.poll(nodes).toBeGreaterThan(0)
  expect(await nodes()).toBeLessThanOrEqual(150)
  const atEnd = await scroller(page).evaluate(el => el.scrollTop)
  expect(atEnd).toBeGreaterThan(1000)

  await scroller(page).evaluate(el => (el.scrollTop = 4000))
  await page.waitForTimeout(200) // rAF-throttled save
  const saved = await scroller(page).evaluate(el => el.scrollTop)

  // Library → Develop → Library keeps the scroll position (SRS-LIB-003)
  await grid(page).getByRole("option").first().dblclick()
  await page.getByRole("application", { name: "Image viewer" }).waitFor({ timeout: 60_000 })
  await page.keyboard.press("g")
  await expect(grid(page)).toBeVisible()
  await expect.poll(() => scroller(page).evaluate(el => el.scrollTop)).toBeGreaterThan(saved - 200)
})

test("filmstrip keeps the active photo in view while stepping through a large catalogue", async ({ page }) => {
  test.setTimeout(180_000)
  await seed(page, 500)
  await grid(page).getByRole("option").first().dblclick()
  await page.getByRole("application", { name: "Image viewer" }).waitFor({ timeout: 60_000 })

  const strip = page.getByRole("listbox", { name: "Filmstrip" })
  await expect(strip).toBeVisible()
  expect(await strip.getByRole("option").count()).toBeLessThan(80)

  for (let i = 0; i < 40; i++) await page.keyboard.press("ArrowRight")
  const active = strip.getByRole("option", { selected: true })
  await expect(active).toBeVisible()
  const [a, s] = [await active.boundingBox(), await strip.boundingBox()]
  expect(a!.x).toBeGreaterThanOrEqual(s!.x - 1)
  expect(a!.x + a!.width).toBeLessThanOrEqual(s!.x + s!.width + 1)
})
