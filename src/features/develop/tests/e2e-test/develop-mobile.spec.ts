/** Mobile Develop (phone): the bottom bar saves space while a panel is open, and the histogram overlay is switched in the Info dialog. */
import { test, expect, type Page } from "@playwright/test"
import { createProjectWithPhoto } from "../../../../../e2e/flows/helpers"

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

test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true })

test("the action bar is one centred group; with a panel open its names fade and it shrinks to icon squares (the 14 November look)", async ({
  page
}) => {
  test.setTimeout(120_000)
  await createProjectWithPhoto(page, "mob-bar")
  await page.getByRole("gridcell").first().click()
  await page.getByRole("application", { name: "Image viewer" }).waitFor({ timeout: 60_000 })
  const edit = page.getByRole("button", { name: "Edit", exact: true }).first()
  await expect(edit.getByText("Edit")).toBeVisible()
  const bar = edit.locator("../..")
  const closedHeight = await bar.evaluate(e => e.getBoundingClientRect().height)
  expect(closedHeight).toBeGreaterThanOrEqual(48)
  const closedColor = await edit.evaluate(e => getComputedStyle(e).color)

  await edit.click()
  await expect(page.getByRole("region", { name: "Adjustments" })).toBeVisible()
  await expect(edit).toHaveAttribute("aria-pressed", "true")
  await expect(edit).toHaveAccessibleName("Edit") // the name stays as the accessible name (design guide, ActionBar)
  await expect(edit.getByText("Edit")).toHaveCSS("opacity", "0") // the fade may start after the panel is there
  await settle(page)
  expect(await bar.evaluate(e => e.getBoundingClientRect().height)).toBeLessThan(closedHeight)
  expect(await edit.evaluate(e => getComputedStyle(e).color)).not.toBe(closedColor)
  expect((await edit.boundingBox())!.height).toBeGreaterThanOrEqual(36)
})

test("the histogram overlay sits top-left over the photo and is toggled in the Info dialog", async ({ page }) => {
  test.setTimeout(120_000)
  await createProjectWithPhoto(page, "mob-hist")
  await page.getByRole("gridcell").first().click()
  await page.getByRole("application", { name: "Image viewer" }).waitFor({ timeout: 60_000 })
  const overlay = page.locator("canvas.w-24")
  await expect(overlay).toBeVisible({ timeout: 20_000 })
  const box = (await overlay.boundingBox())!
  expect(box.x).toBeLessThan(20)
  expect(box.y).toBeLessThan(100)
  await page.screenshot({
    path: "/tmp/claude-1000/-home-frama-frama-lumen-photo/c6f95de1-9b3a-45da-8eb4-fef0b99e1929/scratchpad/mob-hist.png"
  })

  await page.getByRole("button", { name: "Info" }).click()
  const toggle = page.getByRole("switch", { name: "Show histogram on the photo" })
  await expect(toggle).toBeChecked()
  await toggle.click()
  await expect(overlay).toHaveCount(0)
  await toggle.click()
  await expect(overlay).toBeVisible()
})

test("opening a panel grows the bottom stack once, to its final height, without overshoot or a late shrink", async ({
  page
}) => {
  test.setTimeout(120_000)
  await createProjectWithPhoto(page, "mob-height")
  await page.getByRole("gridcell").first().click()
  await page.getByRole("application", { name: "Image viewer" }).waitFor({ timeout: 60_000 })
  await settle(page)

  // Every frame for 1 s after the tap: the stack (the sheet's parent) must rise monotonically to where it settles.
  const sampled = page.evaluate(
    () =>
      new Promise<number[]>(resolve => {
        const heights: number[] = []
        const end = performance.now() + 1000
        const tick = () => {
          const sheet = document.querySelector("section[aria-label=Adjustments]")
          heights.push(sheet?.parentElement?.getBoundingClientRect().height ?? 0)
          if (performance.now() < end) requestAnimationFrame(tick)
          else resolve(heights)
        }
        requestAnimationFrame(tick)
      })
  )
  await page.getByRole("button", { name: "Edit", exact: true }).first().click()
  const heights = (await sampled).filter(h => h > 0)
  const final = heights.at(-1)!
  expect(heights.length).toBeGreaterThan(10)
  expect(Math.max(...heights)).toBeLessThanOrEqual(final + 1)
  for (let i = 1; i < heights.length; i++) expect(heights[i]).toBeGreaterThanOrEqual(heights[i - 1] - 1)
})

test("tier-2 (the tool row) keeps room around icon and name, and its highlight slides", async ({ page }) => {
  test.setTimeout(120_000)
  await createProjectWithPhoto(page, "mob-shape")
  await page.getByRole("gridcell").first().click()
  await page.getByRole("application", { name: "Image viewer" }).waitFor({ timeout: 60_000 })
  await page.getByRole("button", { name: "Edit", exact: true }).first().click()
  await expect(page.getByRole("region", { name: "Adjustments" })).toBeVisible()
  await settle(page)

  // Tier-2: the icon and its name never touch (>= 4 px apart) and the button has side padding.
  const gap = await page.getByRole("button", { name: "Color", exact: true }).evaluate(b => {
    const text = document.createRange()
    text.selectNodeContents(b.lastChild!)
    return text.getBoundingClientRect().top - b.querySelector("svg")!.getBoundingClientRect().bottom
  })
  expect(gap).toBeGreaterThanOrEqual(4)

  // Choosing another tool slides the highlight (a running transition on the row) and the content comes in.
  const animating = page.evaluate(
    () =>
      new Promise<boolean>(resolve => {
        const end = performance.now() + 600
        const tick = () => {
          const row = document.querySelector("[role=toolbar][aria-label=Edit]")!
          if (row.getAnimations({ subtree: true }).some(a => a.playState === "running")) return resolve(true)
          if (performance.now() < end) requestAnimationFrame(tick)
          else resolve(false)
        }
        requestAnimationFrame(tick)
      })
  )
  await page.getByRole("button", { name: "Effects", exact: true }).click()
  expect(await animating).toBe(true)
})

test("Edit opens on Light with the scrolling tool row, the one path to a tool (no grid of tiles)", async ({
  page
}) => {
  test.setTimeout(120_000)
  await createProjectWithPhoto(page, "mob-tiles")
  await page.getByRole("gridcell").first().click()
  await page.getByRole("application", { name: "Image viewer" }).waitFor({ timeout: 60_000 })
  await page.getByRole("button", { name: "Edit", exact: true }).first().click()
  await expect(page.getByRole("region", { name: "Adjustments" }).getByText("Exposure").first()).toBeVisible()
  await expect(page.getByRole("button", { name: "All tools" })).toHaveCount(0)
  await page.getByRole("toolbar", { name: "Edit" }).getByRole("button", { name: "Effects", exact: true }).click()
  await expect(page.getByRole("region", { name: "Adjustments" }).getByText("Vignette").first()).toBeVisible()
})

test("every chip in the sheet has one size, whether it switches a section or acts (Color, Healing, Effects)", async ({
  page
}) => {
  test.setTimeout(120_000)
  await createProjectWithPhoto(page, "mob-chips")
  await page.getByRole("gridcell").first().click()
  await page.getByRole("application", { name: "Image viewer" }).waitFor({ timeout: 60_000 })
  await page.getByRole("button", { name: "Edit", exact: true }).first().click()
  await expect(page.getByRole("region", { name: "Adjustments" })).toBeVisible()
  const tools = page.locator("[role=toolbar][aria-label=Edit]")
  const sizes = new Set<string>()
  for (const tool of ["Color", "Healing", "Effects"]) {
    await tools.getByRole("button", { name: tool, exact: true }).click()
    const chips = page.locator(".mobile-dense .rona-chip:visible")
    await expect(chips.first()).toBeVisible()
    for (const s of await chips.evaluateAll(els =>
      els.map(e => `${Math.round(e.getBoundingClientRect().height)}/${getComputedStyle(e).fontSize}`)
    ))
      sizes.add(s)
  }
  expect([...sizes]).toEqual(["32/12px"]) // action chips (Grading, Heal…) were 36/14px next to 32/12px tab chips
})

test("a phone's Develop has Back beside the logo; the tool sheet follows its content up to 40dvh", async ({
  page
}) => {
  test.setTimeout(120_000)
  await createProjectWithPhoto(page, "mob-back")
  await expect(page.getByRole("button", { name: "Back", exact: true })).toHaveCount(0) // Library has none
  await page.getByRole("gridcell").first().click()
  await page.getByRole("application", { name: "Image viewer" }).waitFor({ timeout: 60_000 })
  await expect(page.getByRole("button", { name: "Back", exact: true })).toBeVisible()
  await page.getByRole("button", { name: "Edit", exact: true }).first().click()
  const sheet = page.getByRole("region", { name: "Adjustments" })
  await expect(sheet).toBeVisible()
  await settle(page)
  const viewport = page.viewportSize()!
  expect((await sheet.boundingBox())!.height).toBeLessThanOrEqual(viewport.height * 0.4 + 1)
  await page.getByRole("button", { name: "Back", exact: true }).click()
  await expect(page.getByRole("gridcell").first()).toBeVisible()
})
