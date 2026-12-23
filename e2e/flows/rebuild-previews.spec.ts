/** Previews made again when a project is opened without them (ADR-0027): the database travels with the folder, the
 *  thumbnails stay in the browser that made them. The Library cells are on screen before their pictures exist, so each
 *  one has to notice its picture landing, and the photos being looked at come first. The "picked folder" is a folder in
 *  the browser's private file system. */
import { test, expect, type Page } from "@playwright/test"

const ROOT = "e2e-rebuild"
const RAW_ROUTE = "/__fixture/lx7.rw2"

/**
 * Fills the test folder with distinct photos, imports it through "Open folder" and waits until the project is saved.
 * @param page - The page.
 * @param jpegs - How many JPEGs to generate.
 * @param raw - Whether a RAW lies next to them.
 */
async function importFolder(page: Page, jpegs: number, raw: boolean): Promise<void> {
  await page.addInitScript(root => {
    window.showDirectoryPicker = async () =>
      (await navigator.storage.getDirectory()).getDirectoryHandle(root, { create: true })
  }, ROOT)
  await page.route(`**${RAW_ROUTE}`, route => route.fulfill({ path: "e2e/fixtures/raw/lx7.rw2" }))
  await page.goto("/")
  await page.evaluate(
    async ([root, count, rawUrl]) => {
      const dir = await (await navigator.storage.getDirectory()).getDirectoryHandle(root, { create: true })
      const add = async (name: string, blob: Blob) => {
        const w = await (await dir.getFileHandle(name, { create: true })).createWritable()
        await w.write(blob)
        await w.close()
      }
      const c = new OffscreenCanvas(1600, 1200)
      const ctx = c.getContext("2d")!
      for (let i = 0; i < count; i++) {
        ctx.fillStyle = `hsl(${(i * 47) % 360} 60% 50%)`
        ctx.fillRect(0, 0, 1600, 1200)
        ctx.fillStyle = "#fff"
        ctx.fillRect((i * 173) % 1400, (i * 97) % 1000, 200, 200)
        await add(
          `p${String(i).padStart(3, "0")}.jpg`,
          await c.convertToBlob({ type: "image/jpeg", quality: 0.8 })
        )
      }
      if (rawUrl) await add("raw.rw2", await (await fetch(rawUrl)).blob())
    },
    [ROOT, jpegs, raw ? RAW_ROUTE : ""] as const
  )
  await openFolder(page)
  await expect.poll(async () => (await catalogOrder(page)).length, { timeout: 120_000 }).toBe(jpegs + Number(raw))
  await expect(page.getByText("Saved", { exact: true }).locator("visible=true").first()).toBeVisible()
}

/**
 * Opens the test folder from a fresh page load.
 * @param page - The page.
 */
async function openFolder(page: Page): Promise<void> {
  await page.goto("/")
  await page
    .getByRole("button", { name: /open folder/i })
    .first()
    .click()
  await page.getByRole("gridcell").first().waitFor({ timeout: 90_000 })
}

/**
 * The photo ids in the order the project file holds them.
 * @param page - The page.
 * @returns The ids, none while the file is not there or is being written.
 */
const catalogOrder = (page: Page): Promise<string[]> =>
  page.evaluate(async root => {
    try {
      const dir = await (await navigator.storage.getDirectory()).getDirectoryHandle(root)
      const db = JSON.parse(await (await (await dir.getFileHandle(".rona-db.json")).getFile()).text())
      return (db.images as { id: string }[]).map(i => i.id)
    } catch {
      return []
    }
  }, ROOT)

/**
 * Deletes the thumbnails and previews this browser keeps, as if the folder came from another device.
 * @param page - The page.
 * @returns How many asset folders were deleted.
 */
const dropPreviews = (page: Page): Promise<number> =>
  page.evaluate(async root => {
    let dropped = 0
    for await (const [name, project] of (await navigator.storage.getDirectory()).entries()) {
      if (project.kind !== "directory" || name === root) continue
      for await (const kind of (project as FileSystemDirectoryHandle).keys()) {
        if (kind !== "thumbnails" && kind !== "previews") continue
        await (project as FileSystemDirectoryHandle).removeEntry(kind, { recursive: true })
        dropped++
      }
    }
    return dropped
  }, ROOT)

test("every cell shows its picture once the previews are rebuilt, without leaving the Library", async ({
  page
}) => {
  test.setTimeout(240_000)
  await importFolder(page, 5, true)
  expect(await dropPreviews(page)).toBe(2)
  await openFolder(page)
  await expect(page.getByRole("gridcell")).toHaveCount(6)
  // Nothing is scrolled, clicked or remounted from here on.
  const blank = () =>
    page
      .getByRole("gridcell")
      .evaluateAll(cells =>
        cells.filter(c => !c.querySelector("img")?.naturalWidth).map(c => c.getAttribute("aria-label"))
      )
  await expect.poll(blank, { timeout: 60_000 }).toEqual([])
})

test("the photos on screen get their pictures before the rest of the project", async ({ page }) => {
  test.setTimeout(300_000)
  const count = 90
  await importFolder(page, count, false)
  const order = await catalogOrder(page)
  expect(await dropPreviews(page)).toBe(2)
  await openFolder(page)

  // Newest first is the default order, so what is on screen is the end of the catalog.
  const shown = await page.evaluate(() =>
    [...document.querySelectorAll<HTMLElement>("[role=gridcell]")]
      .filter(c => c.getBoundingClientRect().top < innerHeight)
      .map(c => c.dataset.imageId!)
  )
  expect(shown.length).toBeGreaterThan(0)
  expect(Math.min(...shown.map(id => order.indexOf(id)))).toBeGreaterThan(count / 2)

  // Watched frame by frame inside the page: the moment the screen is full, the rebuild must still have photos to do.
  const full = await page.waitForFunction(
    () => {
      const cells = [...document.querySelectorAll("[role=gridcell]")].filter(
        c => c.getBoundingClientRect().top < innerHeight
      )
      if (cells.length === 0 || cells.some(c => !c.querySelector("img")?.naturalWidth)) return null
      return { rebuild: /Rebuilding previews \d+ of \d+/.exec(document.body.innerText)?.[0] ?? "ended" }
    },
    undefined,
    { polling: "raf", timeout: 60_000 }
  )
  expect((await full.jsonValue())!.rebuild).toMatch(/^Rebuilding previews/)
})
