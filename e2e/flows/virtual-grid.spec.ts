/** In-repo virtualisation (WP-1.7, SRS-LIB-001..003): bounded DOM at thousands of photos, scroll, filmstrip, restore. */
import { test, expect, type Page } from "@playwright/test"

async function seed(page: Page, count: number) {
  await page.goto("/")
  await page.getByRole("button", { name: /new project/i }).click()
  await page.getByRole("textbox").first().fill("virtual")
  await page.getByRole("button", { name: "Create" }).click()
  await page.getByRole("button", { name: "Close" }).click()
  await page.getByRole("button", { name: "Settings", exact: true }).click()
  await page.getByRole("button", { name: "Performance" }).click()
  await page.getByLabel("Number of demo photos to seed").fill(String(count))
  await page.getByRole("button", { name: "Seed demo catalog" }).click()
  await expect(page.getByText(`Seeded ${count.toLocaleString()} demo photos`)).toBeVisible({ timeout: 90_000 })
  await page.keyboard.press("Escape")
}

const grid = (page: Page) => page.getByRole("grid", { name: "Photo grid" })
const scroller = (page: Page) => grid(page).locator("xpath=..")

test("grid renders a bounded number of nodes, scrolls to the end and restores the position", async ({ page }) => {
  test.setTimeout(180_000)
  await seed(page, 3000)
  await expect(grid(page)).toBeVisible()

  const nodes = () => grid(page).getByRole("gridcell").count()
  expect(await nodes()).toBeGreaterThan(0)
  expect(await nodes()).toBeLessThanOrEqual(150) // 3,000 photos, only the window (+ overscan) is in the DOM

  await scroller(page).evaluate(el => (el.scrollTop = el.scrollHeight))
  await expect.poll(nodes).toBeGreaterThan(0)
  expect(await nodes()).toBeLessThanOrEqual(150)
  const atEnd = await scroller(page).evaluate(el => el.scrollTop)
  expect(atEnd).toBeGreaterThan(1000)

  await scroller(page).evaluate(el => (el.scrollTop = 4000))
  await page.waitForTimeout(200) // NOSONAR: rAF-throttled save has no observable signal
  const saved = await scroller(page).evaluate(el => el.scrollTop)

  // Library → Develop → Library keeps the scroll position (SRS-LIB-003)
  // .first() is an overscan row outside the viewport: dblclick() would scroll it into view and move the position under test.
  await grid(page).getByRole("gridcell").first().dispatchEvent("dblclick")
  await page.getByRole("application", { name: "Image viewer" }).waitFor({ timeout: 60_000 })
  await page.keyboard.press("g")
  await expect(grid(page)).toBeVisible()
  await expect.poll(() => scroller(page).evaluate(el => el.scrollTop)).toBeGreaterThan(saved - 200)
})

test("filmstrip keeps the active photo in view while stepping through a large catalogue", async ({ page }) => {
  test.setTimeout(180_000)
  await seed(page, 500)
  await grid(page).getByRole("gridcell").first().dblclick()
  await page.getByRole("application", { name: "Image viewer" }).waitFor({ timeout: 60_000 })

  const strip = page.getByRole("listbox", { name: "Filmstrip" })
  await expect(strip).toBeVisible()
  expect(await strip.getByRole("option").count()).toBeLessThan(80)

  for (let i = 0; i < 40; i++) await page.keyboard.press("ArrowRight")
  const active = strip.getByRole("option", { selected: true })
  await expect(active).toBeVisible()
  // A step to the neighbour glides (smooth scroll), so poll until the strip has settled on the active photo.
  await expect
    .poll(async () => {
      const [a, s] = [await active.boundingBox(), await strip.boundingBox()]
      return a!.x >= s!.x - 1 && a!.x + a!.width <= s!.x + s!.width + 1
    })
    .toBe(true)
})

test("grid semantics and keyboard: counts, one tab stop, arrows / Page / Home / End move focus through a virtualised grid", async ({
  page
}) => {
  test.setTimeout(180_000)
  await seed(page, 500)
  const g = grid(page)
  await expect(g).toHaveAttribute("aria-rowcount", /^\d+$/)
  await expect(g).toHaveAttribute("aria-colcount", /^\d+$/)
  const columns = Number(await g.getAttribute("aria-colcount"))
  const rows = Number(await g.getAttribute("aria-rowcount"))
  expect(rows).toBe(Math.ceil(500 / columns))
  await expect(g.getByRole("row").first()).toHaveAttribute("aria-rowindex", "1")
  await expect(g.getByRole("gridcell").first()).toHaveAttribute("aria-colindex", "1")

  // exactly one cell is in the tab order, however many are rendered
  expect(await g.locator('[role="gridcell"][tabindex="0"]').count()).toBe(1)

  const focusedRow = () =>
    page.evaluate(() => {
      const row = document.activeElement?.closest('[role="row"]')
      return Number(row?.getAttribute("aria-rowindex") ?? 0)
    })
  const focusedCol = () => page.evaluate(() => Number(document.activeElement?.getAttribute("aria-colindex") ?? 0))

  await g.getByRole("gridcell").first().focus()
  await page.keyboard.press("ArrowRight")
  await expect.poll(focusedCol).toBe(2)
  await page.keyboard.press("ArrowDown")
  await expect.poll(focusedRow).toBe(2)
  await page.keyboard.press("ArrowLeft")
  await expect.poll(focusedCol).toBe(1)
  await page.keyboard.press("PageDown")
  await expect.poll(focusedRow).toBeGreaterThan(2)
  await page.keyboard.press("End") // the last of 500 photos, scrolled into view and rendered
  await expect.poll(focusedRow).toBe(rows)
  expect(await g.getByRole("gridcell").count()).toBeLessThanOrEqual(150)
  await page.keyboard.press("Home")
  await expect.poll(focusedRow).toBe(1)
  await page.keyboard.press("Space")
  await expect(g.getByRole("gridcell").first()).toHaveAttribute("aria-selected", "true")

  // Tab leaves the grid (one stop), Shift+Tab comes back to the same cell
  await page.keyboard.press("Tab")
  expect(await page.evaluate(() => !!document.activeElement?.closest('[role="grid"]'))).toBe(false)
  await page.keyboard.press("Shift+Tab")
  await expect.poll(focusedRow).toBe(1)
})

test("filmstrip keyboard: one tab stop, ←/→/Home/End move focus and open the photo", async ({ page }) => {
  test.setTimeout(180_000)
  await seed(page, 200)
  await grid(page).getByRole("gridcell").first().dblclick()
  await page.getByRole("application", { name: "Image viewer" }).waitFor({ timeout: 60_000 })
  const strip = page.getByRole("listbox", { name: "Filmstrip" })
  await expect(strip).toBeVisible()
  await expect(strip.locator('[role="option"][tabindex="0"]')).toHaveCount(1)

  await strip.locator('[role="option"][tabindex="0"]').focus()
  const name = () => page.evaluate(() => document.activeElement?.getAttribute("aria-label") ?? "")
  const first = await name()
  await page.keyboard.press("ArrowRight")
  await expect.poll(name).not.toBe(first)
  await expect(strip.getByRole("option", { selected: true })).toBeFocused()
  await page.keyboard.press("End")
  await expect.poll(name).not.toBe(first) // the far end of the strip, rendered on demand
  await expect(strip.getByRole("option", { selected: true })).toBeFocused()
  expect(await strip.getByRole("option").count()).toBeLessThan(80)
  await page.keyboard.press("Home")
  await expect.poll(name).toBe(first)
})
