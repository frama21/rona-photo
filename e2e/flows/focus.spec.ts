/**
 * Focus management (SRS-CTL-018, SRS-A11-009, TC-073, TC-081): Tab through each screen and check that the focused
 * element is never fully covered by sticky UI, and that dialogs trap focus and give it back.
 */
import { test, expect, type Page } from "@playwright/test"
import { createProjectWithPhoto } from "./helpers"

/** Tabs `steps` times; returns a description of every stop whose element is entirely covered or off-screen. */
async function obscuredStops(page: Page, steps: number): Promise<string[]> {
  const bad: string[] = []
  for (let i = 0; i < steps; i++) {
    await page.keyboard.press("Tab")
    await page.waitForTimeout(280) // NOSONAR: a toast that covers the focused control fades out (200 ms) before we judge
    const verdict = await page.evaluate(() => {
      const el = document.activeElement as HTMLElement | null
      if (!el || el === document.body) return null
      const r = el.getBoundingClientRect()
      const label = `${el.tagName.toLowerCase()}[${el.getAttribute("aria-label") ?? el.textContent?.trim().slice(0, 24) ?? ""}]`
      if (r.width === 0 || r.height === 0) return null // not rendered (e.g. sr-only skip link before focus)
      const points = [
        [r.left + r.width / 2, r.top + r.height / 2],
        [r.left + 2, r.top + 2],
        [r.right - 2, r.top + 2],
        [r.left + 2, r.bottom - 2],
        [r.right - 2, r.bottom - 2]
      ].filter(([x, y]) => x >= 0 && y >= 0 && x < innerWidth && y < innerHeight)
      if (points.length === 0) return `${label} is outside the viewport`
      // A pointer-events:none control (the histogram zones) is invisible to hit testing: test it as if it took hits.
      const previous = el.style.pointerEvents
      el.style.pointerEvents = "auto"
      const visible = points.some(([x, y]) => {
        const top = document.elementFromPoint(x, y)
        return top !== null && (el === top || el.contains(top) || top.contains(el))
      })
      const covering = document.elementFromPoint(points[0][0], points[0][1])?.tagName.toLowerCase()
      el.style.pointerEvents = previous
      return visible ? null : `${label} is covered by ${covering}`
    })
    if (verdict) bad.push(verdict)
  }
  return bad
}

test("Tab never lands on an element that is entirely covered (Welcome, Library, Develop)", async ({ page }) => {
  test.setTimeout(180_000)
  await page.goto("/")
  expect(await obscuredStops(page, 25)).toEqual([])

  await createProjectWithPhoto(page, "focus")
  await page.locator("body").click({ position: { x: 5, y: 5 } })
  expect(await obscuredStops(page, 60)).toEqual([])

  await page.getByRole("gridcell").first().dblclick()
  await page.getByRole("application", { name: "Image viewer" }).waitFor({ timeout: 60_000 })
  await page.locator("body").click({ position: { x: 5, y: 5 } })
  expect(await obscuredStops(page, 70)).toEqual([])
})

test("Tab is not defeated by a toast: the focused control stays reachable while one is on screen", async ({
  page
}) => {
  test.setTimeout(120_000)
  await createProjectWithPhoto(page, "toast") // the "1 photo imported" toast is still up
  await expect(
    page
      .getByRole("status")
      .filter({ hasText: /imported/i })
      .first()
  ).toBeVisible()
  await page.locator("body").click({ position: { x: 5, y: 5 } })
  expect(await obscuredStops(page, 40)).toEqual([])
})

test("dialogs trap focus and return it to the trigger", async ({ page }) => {
  test.setTimeout(120_000)
  await createProjectWithPhoto(page, "trap")
  const trigger = page.getByRole("button", { name: "Settings", exact: true })
  await trigger.focus()
  await page.keyboard.press("Enter")
  const dialog = page.getByRole("dialog", { name: "Settings" })
  await expect(dialog).toBeVisible()
  const insideDialog = () =>
    page.evaluate(() => !!document.activeElement?.closest('[role="dialog"], [data-base-ui-focus-guard]'))
  // Forward and backward past the ends: focus may pass the primitive's guard for an instant but always returns inside
  for (const key of ["Tab", "Shift+Tab"]) {
    for (let i = 0; i < 40; i++) {
      await page.keyboard.press(key)
      await expect.poll(insideDialog, { message: `${key} ${i}`, timeout: 1000 }).toBe(true)
    }
  }
  await page.keyboard.press("Escape")
  await expect(dialog).toBeHidden()
  await expect(trigger).toBeFocused()
})

test.describe("phone width", () => {
  test.use({ viewport: { width: 390, height: 844 } })

  test("Tab never lands on an element that is entirely covered (Library, Develop with the bottom sheet)", async ({
    page
  }) => {
    test.setTimeout(240_000)
    await createProjectWithPhoto(page, "phone-focus")
    await page.locator("body").click({ position: { x: 5, y: 5 } })
    expect(await obscuredStops(page, 40)).toEqual([])

    await page.getByRole("gridcell").first().dblclick()
    await page.getByRole("application", { name: "Image viewer" }).waitFor({ timeout: 60_000 })
    await page.locator("body").click({ position: { x: 5, y: 5 } })
    expect(await obscuredStops(page, 60)).toEqual([])
  })
})
