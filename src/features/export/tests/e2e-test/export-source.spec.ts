/** File provenance (design-system Katalog.mdx, "Asal file", E3-5): an export written next to the original in a folder
 *  project gets a catalog entry with `source` and the original's marks; once imported, the info panel shows From. */
import { existsSync } from "node:fs"
import { test, expect, type Page } from "@playwright/test"

// Reopening a recent project reads its folder handle from IndexedDB (system Chrome, as in catalog-collections).
const CHROME = process.env.CHROME_PATH ?? "/opt/google/chrome/chrome"
test.skip(!existsSync(CHROME), `needs Google Chrome at ${CHROME} (set CHROME_PATH)`)
test.use({ launchOptions: { executablePath: CHROME } })

const ROOT = "e2e-export-source"

/** Runs `body` against the test folder inside the page. */
const inFolder = <T>(page: Page, body: string): Promise<T> =>
  page.evaluate(
    async ([root, code]) => {
      const dir = await (await navigator.storage.getDirectory()).getDirectoryHandle(root, { create: true })
      return new Function("dir", `return (async () => { ${code} })()`)(dir)
    },
    [ROOT, body]
  ) as Promise<T>

const catalogFiles = (page: Page) =>
  inFolder<
    Array<{
      path: string
      rating: number
      colorLabel: string | null
      flag: string | null
      source?: { path: string; app: string }
    }>
  >(
    page,
    `try { const c = JSON.parse(await (await (await dir.getFileHandle(".creative-suite.json")).getFile()).text())
       return Object.values(c.files) } catch { return [] }`
  )

test("an export next to the original links back to it, inherits its marks, and shows From once imported", async ({
  page
}) => {
  test.setTimeout(240_000)
  await page.addInitScript(root => {
    window.showDirectoryPicker = async () =>
      (await navigator.storage.getDirectory()).getDirectoryHandle(root, { create: true })
  }, ROOT)
  await page.goto("/")
  await inFolder(
    page,
    `for await (const n of dir.keys()) await dir.removeEntry(n, { recursive: true })
     const sub = await dir.getDirectoryHandle("2026", { create: true })
     const c = new OffscreenCanvas(600, 400); const x = c.getContext("2d"); x.fillStyle = "#c93"; x.fillRect(0, 0, 600, 400)
     const w = await (await sub.getFileHandle("IMG_0001.jpg", { create: true })).createWritable()
     await w.write(await c.convertToBlob({ type: "image/jpeg", quality: 0.9 })); await w.close()
     const cat = { app: "creative-suite", schemaVersion: 1, revision: 1, updatedAt: "2026-01-01T00:00:00.000Z",
       writer: { app: "nata-sort", version: "1" }, ext: {}, collections: [],
       files: { a: { path: "2026/IMG_0001.jpg", size: 1, mtime: 1, fp: "1:a:b:c", rating: 4, colorLabel: "green", flag: "pick", keywords: ["wedding"] } } }
     const cw = await (await dir.getFileHandle(".creative-suite.json", { create: true })).createWritable()
     await cw.write(JSON.stringify(cat)); await cw.close()`
  )

  await page
    .getByRole("button", { name: /open folder/i })
    .first()
    .click()
  const cell = page.getByRole("gridcell").first()
  await cell.waitFor({ timeout: 60_000 })

  // Export it next to the original (Save to "Same as source").
  await cell.click()
  await page.getByRole("button", { name: "Export", exact: true }).first().click()
  const dialog = page.getByRole("dialog")
  await dialog.waitFor()
  await dialog
    .getByRole("group", { name: "Save to" })
    .getByRole("button", { name: /Same as source/ })
    .click()
  await dialog.locator("#export-naming").fill("{OriginalName}-edit")
  await dialog
    .getByRole("button", { name: /^Export/ })
    .last()
    .click()

  // The catalog now holds an entry for the export: its marks come from the original and it links back to it.
  await expect
    .poll(async () => (await catalogFiles(page)).filter(f => f.source).length, { timeout: 90_000 })
    .toBe(1)
  const entry = (await catalogFiles(page)).find(f => f.source)!
  expect(entry.path).toMatch(/^2026\/.+\.(jpg|jpeg)$/)
  expect(entry.path).not.toBe("2026/IMG_0001.jpg")
  expect(entry).toMatchObject({
    rating: 4,
    colorLabel: "green",
    flag: "pick",
    source: { path: "2026/IMG_0001.jpg", app: "rona-photo" }
  })

  // Reopened: the export is picked up as a new file, takes its marks from the catalog and shows From in the info panel.
  const projectUrl = page.url()
  await page.goto("/")
  await page.goto(projectUrl)
  await expect(page.getByRole("gridcell")).toHaveCount(2, { timeout: 60_000 })
  const exported = page.getByRole("gridcell").filter({
    hasText: entry.path
      .split("/")
      .at(-1)!
      .replace(/\.[^.]+$/, "")
  })
  await exported.first().click()
  const info = page.getByRole("complementary", { name: /info|metadata/i })
  await expect(info.getByText("From", { exact: true })).toBeVisible({ timeout: 30_000 })
  await expect(info.getByText("IMG_0001.jpg · RONA")).toBeVisible()

  // Develop's Info tab (also the phone Info sheet) has its own File group with the same row.
  await exported.first().dblclick()
  await page.getByRole("tab", { name: "Info", exact: true }).click()
  await expect(page.getByRole("tabpanel", { name: "Info" }).getByText("IMG_0001.jpg · RONA")).toBeVisible({
    timeout: 30_000
  })
})
