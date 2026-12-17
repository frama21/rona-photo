/**
 * Focus rings are never cut off (WCAG 2.4.7 / 2.4.11, UI/UX §3.6): the global ring extends 4 px beyond a control, so a control
 * that sits within 4 px of an `overflow` clip edge shows a ring with a missing side. Every focusable element of every
 * screen and dialog is checked on desktop and on a phone; a failure lists the clipped control and the clipping ancestor.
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

/**
 * Finds focusable elements whose 4 px focus ring would be clipped by an overflow ancestor.
 * @param page - The page.
 * @returns One line per offending ancestor, with samples.
 */
async function clippedRings(page: Page): Promise<string[]> {
  return page.evaluate(() => {
    const RING = 4
    const sel =
      'a[href],button,input,select,textarea,[tabindex]:not([tabindex="-1"]),[role=button],[role=tab],[role=radio],[role=switch],[role=checkbox],[role=slider],[role=option],[role=gridcell],[role=menuitem],[role=combobox]'
    const label = (e: Element) => (e.getAttribute("aria-label") || (e.textContent || "").trim()).slice(0, 22)
    const name = (e: Element) => `${e.tagName.toLowerCase()}${e.id ? "#" + e.id : ""}"${label(e)}"`
    const owner = (a: Element) =>
      `${a.tagName.toLowerCase()}${a.getAttribute("aria-label") ? `"${a.getAttribute("aria-label")}"` : ""}.${String(
        a.className
      )
        .split(/\s+/)
        .filter(c => /overflow|flex-col|w-\d|h-\d|p-\d/.test(c))
        .slice(0, 4)
        .join(".")}`
    const found: Record<string, string[]> = {}
    for (const el of document.querySelectorAll(sel)) {
      const r = el.getBoundingClientRect()
      if (r.width < 2 || r.height < 2) continue
      const cs = getComputedStyle(el)
      // `focus-inset` controls draw their ring inside themselves: nothing to clip.
      if (cs.visibility === "hidden" || cs.display === "none" || el.closest("[inert],[aria-hidden=true]")) continue
      if (el.classList.contains("focus-inset")) continue
      for (let a = el.parentElement; a && a !== document.documentElement; a = a.parentElement) {
        const s = getComputedStyle(a)
        if (s.overflowX === "visible" && s.overflowY === "visible") continue
        const ar = a.getBoundingClientRect()
        const L = ar.left + a.clientLeft
        const T = ar.top + a.clientTop
        const R = L + a.clientWidth
        const B = T + a.clientHeight
        // An item the scroller already hides (scrolled past its edge) is meant to be cut there, and an outer ancestor
        // whose edge it happens to touch is not clipping its ring: stop here (its width, so font metrics, decided before).
        const hiddenX = s.overflowX !== "visible" && (r.left < L - 0.5 || r.right > R + 0.5)
        const hiddenY = s.overflowY !== "visible" && (r.top < T - 0.5 || r.bottom > B + 0.5)
        if (hiddenX || hiddenY) break
        const cut: string[] = []
        // In a scrolling list only its ends matter: an item that scrolls past an edge is meant to be cut there.
        const atStartX = a.scrollLeft <= 0.5
        const atEndX = a.scrollLeft + a.clientWidth >= a.scrollWidth - 0.5
        const atStartY = a.scrollTop <= 0.5
        const atEndY = a.scrollTop + a.clientHeight >= a.scrollHeight - 0.5
        // An item a scrolled list has brought right up to its edge (not at that end) is one the list is scrolling past.
        if (s.overflowX !== "visible" && a.scrollWidth > a.clientWidth + 0.5) {
          if ((!atStartX && r.left - L < RING) || (!atEndX && R - r.right < RING)) break
        }
        if (s.overflowX !== "visible") {
          if (atStartX && r.left >= L - 0.5 && r.left - L < RING) cut.push("left")
          if (atEndX && r.right <= R + 0.5 && R - r.right < RING) cut.push("right")
        }
        if (s.overflowY !== "visible") {
          if (atStartY && r.top >= T - 0.5 && r.top - T < RING) cut.push("top")
          if (atEndY && r.bottom <= B + 0.5 && B - r.bottom < RING) cut.push("bottom")
        }
        if (cut.length) {
          ;(found[`${owner(a)} clips ${cut.join("+")}`] ||= []).push(name(el))
          break
        }
      }
    }
    return Object.entries(found).map(([k, v]) => `${k} <- ${v.length}: ${v.slice(0, 3).join(", ")}`)
  })
}

/**
 * Finds focusable elements whose focus ring is painted over by a neighbouring control (a later sibling with a background
 * sits on top of the 4 px band around them), so the ring shows only partly.
 * @param page - The page.
 * @returns One line per covered control.
 */
async function coveredRings(page: Page): Promise<string[]> {
  return page.evaluate(() => {
    const sel =
      "a[href],button,input,select,textarea,[role=tab],[role=radio],[role=switch],[role=checkbox],[role=gridcell],[role=menuitem]"
    const out: string[] = []
    for (const el of document.querySelectorAll(sel)) {
      const r = el.getBoundingClientRect()
      if (r.width < 6 || r.height < 6 || el.closest("[inert],[aria-hidden=true]")) continue
      if (getComputedStyle(el).visibility === "hidden" || el.classList.contains("focus-inset")) continue
      const pts: Array<[string, number, number]> = [
        ["left", r.left - 2, r.top + r.height / 2],
        ["right", r.right + 2, r.top + r.height / 2],
        ["top", r.left + r.width / 2, r.top - 2],
        ["bottom", r.left + r.width / 2, r.bottom + 2]
      ]
      for (const [side, x, y] of pts) {
        if (x < 0 || y < 0 || x > innerWidth || y > innerHeight) continue
        const top = document.elementFromPoint(x, y)
        if (!top || top === el || el.contains(top) || top.contains(el)) continue
        // Only another control that paints a background over the band counts: layout containers and plain text do not hide a ring.
        const over = top.closest(sel)
        if (!over || over === el) continue
        const bg = getComputedStyle(over).backgroundColor
        if (bg === "rgba(0, 0, 0, 0)" || bg === "transparent") continue
        out.push(
          `${side}: ${(el.getAttribute("aria-label") || el.textContent || el.tagName).trim().slice(0, 20)} <- ${(over.getAttribute("aria-label") || over.textContent || over.tagName).trim().slice(0, 20)}`
        )
        break
      }
    }
    return out
  })
}

/**
 * Audits the current screen state and collects its offenders under a name.
 * @param page - The page.
 * @param all - The collected offenders.
 * @param state - What is on screen.
 */
async function audit(page: Page, all: string[], state: string): Promise<void> {
  await settle(page)
  for (const line of await clippedRings(page)) all.push(`[${state}] ${line}`)
  for (const line of await coveredRings(page)) all.push(`[${state}] covered by a neighbour -> ${line}`)
}

const SETTINGS_SECTIONS = ["About", "Appearance", "Performance", "Storage", "Changelog"]

/**
 * Opens Settings and audits every section it has.
 * @param page - The page.
 * @param all - The collected offenders.
 * @param prefix - Which viewport/screen this is.
 */
async function auditSettings(page: Page, all: string[], prefix: string): Promise<void> {
  await page.getByRole("button", { name: "Settings", exact: true }).first().click()
  const dialog = page.getByRole("dialog", { name: "Settings" })
  await dialog.waitFor()
  for (const name of SETTINGS_SECTIONS) {
    const item = dialog.getByRole("tablist", { name: "Settings sections" }).getByRole("tab", { name })
    if (await item.count()) {
      await item.click()
      await audit(page, all, `${prefix} Settings > ${name}`)
    }
  }
  await page.keyboard.press("Escape")
}

for (const viewport of [
  { name: "desktop", size: { width: 1440, height: 900 } },
  { name: "phone", size: { width: 390, height: 844 } }
]) {
  test(`no focus ring is clipped (${viewport.name})`, async ({ page }) => {
    test.setTimeout(240_000)
    await page.setViewportSize(viewport.size)
    const all: string[] = []
    const v = viewport.name

    await page.goto("/")
    await audit(page, all, `${v} Welcome`)
    await auditSettings(page, all, `${v} Welcome`)

    await createProjectWithPhoto(page, "ring-" + v)
    await audit(page, all, `${v} Library`)
    await auditSettings(page, all, `${v} Library`)

    await page.getByRole("button", { name: "Export", exact: true }).first().click()
    await audit(page, all, `${v} Export`)
    await page.getByRole("switch", { name: "Watermark" }).click()
    await page.getByRole("button", { name: "Edit the watermark" }).click()
    await audit(page, all, `${v} Export > Watermark`)
    await page.keyboard.press("Escape")
    await page.keyboard.press("Escape")

    await page.getByRole("button", { name: "Import photos" }).first().click()
    await audit(page, all, `${v} Import`)
    await page.keyboard.press("Escape")

    await page.getByRole("gridcell").first().dblclick()
    await page.getByRole("application", { name: "Image viewer" }).waitFor({ timeout: 60_000 })
    await audit(page, all, `${v} Develop`)
    if (v === "desktop") {
      for (const tab of ["History", "Sets", "Snapshots", "Info"]) {
        await page.getByRole("tab", { name: tab, exact: true }).click()
        await audit(page, all, `${v} Develop > ${tab}`)
      }
      for (const tool of ["Crop", "Masking", "Presets", "Edit"]) {
        await page
          .getByRole("toolbar")
          .getByRole("button", { name: new RegExp(tool, "i") })
          .first()
          .click()
        await audit(page, all, `${v} Develop > ${tool}`)
      }
      await page
        .getByRole("button", { name: /^Color$/ })
        .first()
        .click()
      await audit(page, all, `${v} Develop > Color section`)
    }

    expect(all, "clipped focus rings:\n" + all.join("\n")).toEqual([])
  })
}
