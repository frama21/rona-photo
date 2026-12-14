/**
 * WCAG 2.2 AA checks that can be automated (SRS-A11-005/008/012/016/018, TC-053/079/081/085): reflow at 320 px and at
 * 200 % zoom, text-spacing overrides, a visible focus ring on every tab stop, label-in-name, the Help button in the
 * same place on every screen, reduced motion, and a page title. The rest of the audit is in wcag-audit-r3.md.
 */
import { test, expect, type Page } from "@playwright/test"
import { createProjectWithPhoto } from "./helpers"

const overflow = (page: Page) =>
  page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)

test("Welcome, Library, Settings and Export reflow at 320 px and at 200 % zoom", async ({ page }) => {
  test.setTimeout(180_000)
  // 200 % zoom of a 1280 × 720 window is a 640 × 360 CSS-pixel viewport
  for (const [label, size] of [
    ["320 px", { width: 320, height: 640 }],
    ["200 % zoom", { width: 640, height: 360 }]
  ] as const) {
    await page.setViewportSize(size)
    await page.goto("/")
    await expect(page.getByRole("button", { name: /new project/i })).toBeVisible()
    expect(await overflow(page), `Welcome at ${label}`).toBeLessThanOrEqual(0)
  }

  await createProjectWithPhoto(page, "reflow")
  for (const size of [
    { width: 320, height: 640 },
    { width: 640, height: 360 }
  ]) {
    await page.setViewportSize(size)
    await expect.poll(() => overflow(page), { message: `Library at ${size.width}` }).toBeLessThanOrEqual(0)
    for (const [open, name] of [
      ["Settings", "Settings"],
      ["Export", "Export"]
    ] as const) {
      await page.getByRole("button", { name: open, exact: true }).click()
      const dialog = page.getByRole("dialog", { name })
      await expect(dialog).toBeVisible()
      expect(await overflow(page), `${name} dialog at ${size.width}`).toBeLessThanOrEqual(0)
      expect(
        await dialog.evaluate(el => el.scrollWidth - el.clientWidth),
        `${name} content at ${size.width}`
      ).toBeLessThanOrEqual(1)
      await page.keyboard.press("Escape")
      await expect(dialog).toBeHidden()
    }
  }
})

test("text-spacing overrides (WCAG 1.4.12) do not clip or overflow the primary screens", async ({ page }) => {
  test.setTimeout(120_000)
  await createProjectWithPhoto(page, "spacing")
  await page.addStyleTag({
    content: `* { line-height: 1.5 !important; letter-spacing: 0.12em !important; word-spacing: 0.16em !important; }
              p { margin-bottom: 2em !important; }`
  })
  await expect.poll(() => overflow(page)).toBeLessThanOrEqual(0)
  await page.getByRole("button", { name: "Settings", exact: true }).click()
  const dialog = page.getByRole("dialog", { name: "Settings" })
  await expect(dialog).toBeVisible()
  expect(await dialog.evaluate(el => el.scrollWidth - el.clientWidth)).toBeLessThanOrEqual(1)
  // every visible button label is still fully shown (not clipped by a fixed-size box)
  const clipped = await page.evaluate(() =>
    [...document.querySelectorAll<HTMLElement>('[role="dialog"] button')]
      .filter(b => b.offsetParent !== null && b.textContent?.trim())
      .filter(
        b =>
          b.scrollWidth > b.clientWidth + 1 &&
          getComputedStyle(b).overflow !== "visible" &&
          getComputedStyle(b).textOverflow !== "ellipsis"
      )
      .map(b => b.textContent!.trim().slice(0, 30))
  )
  expect(clipped).toEqual([])
})

test("every tab stop shows a focus ring; visible labels are part of the accessible name (Library and Develop)", async ({
  page
}) => {
  test.setTimeout(180_000)
  await createProjectWithPhoto(page, "focus-ring")
  const audit = async (steps: number) => {
    const bad: string[] = []
    for (let i = 0; i < steps; i++) {
      await page.keyboard.press("Tab")
      const verdict = await page.evaluate(() => {
        const el = document.activeElement as HTMLElement | null
        if (!el || el === document.body) return null
        const r = el.getBoundingClientRect()
        if (r.width === 0 || r.height === 0) return null
        const label = `${el.tagName.toLowerCase()}[${el.getAttribute("aria-label") ?? el.textContent?.trim().slice(0, 24)}]`
        const cs = getComputedStyle(el)
        // the ring may sit on a child/parent wrapper (Base UI slider thumb, checkbox indicator) — look one level around
        const carriers = [el, el.parentElement, el.firstElementChild].filter((n): n is HTMLElement => !!n)
        const ring = carriers.some(n => {
          const c = getComputedStyle(n)
          return (
            (c.outlineStyle !== "none" && parseFloat(c.outlineWidth) > 0) ||
            (c.boxShadow !== "none" && c.boxShadow !== "")
          )
        })
        // 2.5.3 label in name: a visible text label must appear in the accessible name
        const text = (el.textContent ?? "").trim().replace(/\\s+/g, " ")
        const aria = el.getAttribute("aria-label")
        const nameProblem =
          aria &&
          text.length >= 3 &&
          !aria.toLowerCase().includes(text.toLowerCase()) &&
          /^[\\p{L}\\d ]+$/u.test(text)
        return !ring
          ? `${label}: no focus ring (outline ${cs.outlineStyle}, shadow ${cs.boxShadow.slice(0, 20)})`
          : nameProblem
            ? `${label}: visible text "${text}" is not in its name "${aria}"`
            : null
      })
      if (verdict) bad.push(verdict)
    }
    return bad
  }
  await page.locator("body").click({ position: { x: 4, y: 4 } })
  const library = await audit(45)
  await page.getByRole("gridcell").first().dblclick()
  await page.getByRole("application", { name: "Image viewer" }).waitFor({ timeout: 60_000 })
  await page.locator("body").click({ position: { x: 4, y: 4 } })
  const develop = await audit(60)
  expect([...library, ...develop]).toEqual([])
})

test("Help sits in the same place on Welcome, Library and Develop (3.2.6)", async ({ page }) => {
  test.setTimeout(120_000)
  await page.setViewportSize({ width: 1280, height: 720 })
  await page.goto("/")
  const spot = async () => {
    const b = (await page.getByRole("button", { name: "Keyboard shortcuts", exact: true }).boundingBox())!
    const s = (await page.getByRole("button", { name: "Settings", exact: true }).boundingBox())!
    return { fromRight: 1280 - (b.x + b.width), top: b.y, gapToSettings: s.x - (b.x + b.width) }
  }
  const welcome = await spot()
  await createProjectWithPhoto(page, "help")
  const library = await spot()
  await page.getByRole("gridcell").first().dblclick()
  await page.getByRole("application", { name: "Image viewer" }).waitFor({ timeout: 60_000 })
  // the page-enter animation (160 ms) must have finished before positions are comparable
  await expect.poll(async () => Math.abs((await spot()).top - library.top)).toBeLessThan(0.5)
  const develop = await spot()
  // 3.2.6 asks for the same relative order, not the same pixel: the top-right cluster, Help immediately before
  // Settings, on every screen (the bar's other buttons differ per screen, e.g. Import only in Library)
  for (const s of [welcome, library, develop]) {
    expect(s.top).toBeLessThan(60)
    expect(s.gapToSettings).toBeLessThan(16)
  }
  expect(Math.abs(welcome.top - library.top)).toBeLessThan(12)
})

test.describe("reduced motion", () => {
  test("with Reduce animations on, dialogs and toasts only fade: nothing moves or scales (2.3.3, TC-053)", async ({
    page
  }) => {
    test.setTimeout(120_000)
    await createProjectWithPhoto(page, "motion")
    // Reduce animations is the app's own switch (the OS preference is not read, ADR-0038).
    await page.getByRole("button", { name: "Settings", exact: true }).click()
    await page.getByRole("tab", { name: "Appearance" }).click()
    await page.getByRole("switch", { name: "Reduce animations" }).click()
    await expect(page.locator("html")).toHaveAttribute("data-reduce-motion", "true")
    await page.getByRole("button", { name: "Close" }).click()
    await page.getByRole("button", { name: "Settings", exact: true }).click()
    await expect(page.getByRole("dialog", { name: "Settings" })).toBeVisible()
    const moving = await page.evaluate(() => {
      const props = new Set(["transform", "translate", "scale", "rotate"])
      return document
        .getAnimations()
        .flatMap(a => (a.effect as KeyframeEffect | null)?.getKeyframes() ?? [])
        .flatMap(k => Object.keys(k))
        .filter(k => props.has(k))
    })
    expect(moving).toEqual([])
  })
})

test("the page has a title, and a language", async ({ page }) => {
  await page.goto("/")
  expect((await page.title()).trim().length).toBeGreaterThan(2)
  await expect(page.locator("html")).toHaveAttribute("lang", /^(en|id)$/)
})
