/**
 * Visible feedback and motion (UX pass 2): the Reduce animations setting, the action HUD, Undo for Remove from catalog,
 * and the View Transition between Library and Develop (which must not run under reduced motion).
 */
import { test, expect, type Page } from "@playwright/test"
import { createProjectWithPhoto } from "./helpers"

/** Resolves once no finite animation or transition is running (a scroll-driven one never settles, so it is skipped). */
const settle = (page: Page) =>
  page.waitForFunction(async () => {
    await new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r))) // let a just-started animation begin
    return document
      .getAnimations()
      .every(
        a =>
          a.timeline !== document.timeline ||
          a.effect?.getComputedTiming().iterations === Infinity ||
          a.playState !== "running"
      )
  })

const REDUCE_KEY = "rona-store"

/**
 * Counts calls to `document.startViewTransition` from now on.
 * @param page - The page.
 */
async function countViewTransitions(page: Page): Promise<void> {
  await page.evaluate(() => {
    const w = window as unknown as { __vt: number }
    w.__vt = 0
    const orig = document.startViewTransition?.bind(document)
    if (!orig) return
    document.startViewTransition = ((cb: never) => {
      w.__vt++
      return orig(cb)
    }) as typeof document.startViewTransition
  })
}

test("Settings ▸ Appearance ▸ Reduce animations is off by default, switches motion off, and is remembered", async ({
  page
}) => {
  test.setTimeout(120_000)
  await createProjectWithPhoto(page, "ux-reduce")
  const root = page.locator("html")
  await expect(root).not.toHaveAttribute("data-reduce-motion", "true")

  await page.getByRole("button", { name: "Settings", exact: true }).click()
  await page.getByRole("tab", { name: "Appearance" }).click()
  const toggle = page.getByRole("switch", { name: "Reduce animations" })
  await expect(toggle).not.toBeChecked()
  await toggle.click()
  await expect(root).toHaveAttribute("data-reduce-motion", "true")
  // Movement and scaling are gone (an entrance becomes a fade); the duration tokens stay.
  expect(
    await page.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue("--dur-base").trim())
  ).toBe("180ms")
  expect(await page.evaluate(k => JSON.parse(localStorage.getItem(k)!).state.ui.reduceMotion, REDUCE_KEY)).toBe(
    true
  )

  await page.reload()
  await expect(root).toHaveAttribute("data-reduce-motion", "true")
})

test("rating a photo is confirmed in the HUD; removing one offers Undo that brings it back", async ({ page }) => {
  test.setTimeout(120_000)
  await createProjectWithPhoto(page, "ux-hud")
  const cell = page.getByRole("gridcell").first()
  await cell.click()
  await page.keyboard.press("Shift+4")
  await expect(page.getByText("Rated 4 stars").first()).toBeVisible()

  await cell.click({ button: "right" })
  await page.getByRole("menuitem", { name: "Remove from catalog" }).click()
  await page
    .getByRole("dialog")
    .getByRole("button", { name: /^(Remove|Delete|OK|Confirm)/ })
    .click()
  await expect(page.getByRole("gridcell")).toHaveCount(0)
  await page.getByRole("button", { name: "Undo" }).click()
  await expect(page.getByRole("gridcell")).toHaveCount(1)
  await expect(page.getByRole("gridcell").first()).toHaveAccessibleName(/4 stars/)
})

test("opening a photo runs one View Transition, and none under Reduce animations", async ({ page }) => {
  test.setTimeout(120_000)
  await createProjectWithPhoto(page, "ux-vt")
  const supported = await page.evaluate(() => "startViewTransition" in document)
  test.skip(!supported, "this browser has no View Transitions: the plain page-enter animation is the fallback")
  // The screens' code is warmed when idle (and on hover); a change animates only once it is in, so make sure it is.
  await page.evaluate(async () => {
    const { preloadRoutes } = await import("/src/app/router/services/route-preload.service.ts")
    await preloadRoutes()
  })
  await countViewTransitions(page)
  await page.getByRole("gridcell").first().dblclick()
  await page.getByRole("application", { name: "Image viewer" }).waitFor({ timeout: 60_000 })
  expect(await page.evaluate(() => (window as unknown as { __vt: number }).__vt)).toBe(1)
  await expect(page.locator("html")).not.toHaveAttribute("data-vt", /.*/)

  await page.goBack()
  await expect(page.getByRole("grid", { name: "Photo grid" })).toBeVisible()
  await page.evaluate(() => document.documentElement.setAttribute("data-reduce-motion", "true"))
  await countViewTransitions(page)
  await page.getByRole("gridcell").first().dblclick()
  await page.getByRole("application", { name: "Image viewer" }).waitFor({ timeout: 60_000 })
  expect(await page.evaluate(() => (window as unknown as { __vt: number }).__vt)).toBe(0)
})

test("a screen change never plays the enter animation on top of the transition (no blank frame, no second fade)", async ({
  page
}) => {
  test.setTimeout(120_000)
  await createProjectWithPhoto(page, "ux-blank")
  const supported = await page.evaluate(() => "startViewTransition" in document)
  test.skip(!supported, "no View Transitions: the enter animation is the only animation there")
  await page.evaluate(async () => {
    const { preloadRoutes } = await import("/src/app/router/services/route-preload.service.ts")
    await preloadRoutes()
  })
  // The Library shell just mounted plays its own enter animation: let it finish before watching.
  await page.waitForFunction(
    () =>
      !document
        .getAnimations()
        .some(a => (a as CSSAnimation).animationName === "develop" && a.playState === "running")
  )

  /** Samples, for 1.2 s from now, whether a page-enter ("develop") animation exists on any frame. */
  const watch = () =>
    page.evaluate(
      () =>
        new Promise<number>(resolve => {
          let seen = 0
          const end = performance.now() + 1200
          const tick = () => {
            if (
              document
                .getAnimations()
                .some(a => (a as CSSAnimation).animationName === "develop" && a.playState === "running")
            )
              seen++
            if (performance.now() < end) requestAnimationFrame(tick)
            else resolve(seen)
          }
          requestAnimationFrame(tick)
        })
    )
  const forward = watch()
  await page.getByRole("gridcell").first().dblclick()
  expect(await forward).toBe(0)
  await page.getByRole("application", { name: "Image viewer" }).waitFor({ timeout: 60_000 })
  const back = watch()
  await page.goBack()
  expect(await back).toBe(0)
})

test("on a screen change the navbar and the side panels are held out of the page slide and animate", async ({
  page
}) => {
  test.setTimeout(120_000)
  await createProjectWithPhoto(page, "ux-chrome")
  const supported = await page.evaluate(() => "startViewTransition" in document)
  test.skip(!supported, "no View Transitions")
  await page.evaluate(async () => {
    const { preloadRoutes } = await import("/src/app/router/services/route-preload.service.ts")
    await preloadRoutes()
  })
  await settle(page)

  const seen = page.evaluate(
    () =>
      new Promise<string[]>(resolve => {
        const names = new Set<string>()
        const end = performance.now() + 1200
        const tick = () => {
          for (const a of document.getAnimations()) {
            const pseudo = (a.effect as KeyframeEffect | null)?.pseudoElement
            if (pseudo) names.add(pseudo)
            const n = (a as CSSAnimation).animationName
            if (n === "panel-in") names.add(n)
          }
          if (performance.now() < end) requestAnimationFrame(tick)
          else resolve([...names])
        }
        requestAnimationFrame(tick)
      })
  )
  await page.getByRole("gridcell").first().dblclick()
  const names = await seen
  for (const n of ["navbar", "left-panel", "right-panel"]) expect(names.join()).toContain(`(${n})`)
  // The panels' own entrance plays; their blocks no longer stagger in (a frequent surface, ADR-0038).
  expect(names).toContain("panel-in")
})
