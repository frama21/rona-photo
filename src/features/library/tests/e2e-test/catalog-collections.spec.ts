/** NATA's sort folders in the shared catalog (design-system Katalog.mdx, "Koleksi folder NATA"): each one is a
 *  collection whose members are the files in a subfolder. RONA shows them, keeps every member, follows another app's
 *  changes when the project is reopened, and imports the files added to the folder since. */
import { existsSync } from "node:fs"
import { test, expect, type Page } from "@playwright/test"

// Reopening a recent project reads its folder handle from IndexedDB, which crashes Playwright's bundled Chromium for
// browser-private (OPFS) folders, so this spec runs in the system Google Chrome.
const CHROME = process.env.CHROME_PATH ?? "/opt/google/chrome/chrome"
test.skip(!existsSync(CHROME), `needs Google Chrome at ${CHROME} (set CHROME_PATH)`)
test.use({ launchOptions: { executablePath: CHROME } })

const ROOT = "e2e-collections"

/** Runs `fn(dir)` against the test folder inside the page. */
const inFolder = <T>(page: Page, fn: string): Promise<T> =>
  page.evaluate(
    async ([root, body]) => {
      const dir = await (await navigator.storage.getDirectory()).getDirectoryHandle(root, { create: true })
      return new Function("dir", `return (async () => { ${body} })()`)(dir)
    },
    [ROOT, fn]
  ) as Promise<T>

/** Writes a small JPEG (its colour makes the files differ) at `path` in the test folder. */
const jpeg = (path: string, color: string) => `
  const parts = ${JSON.stringify(path)}.split("/"); let d = dir
  for (const p of parts.slice(0, -1)) d = await d.getDirectoryHandle(p, { create: true })
  const c = new OffscreenCanvas(600, 400); const x = c.getContext("2d"); x.fillStyle = ${JSON.stringify(color)}; x.fillRect(0, 0, 600, 400)
  const w = await (await d.getFileHandle(parts.at(-1), { create: true })).createWritable()
  await w.write(await c.convertToBlob({ type: "image/jpeg", quality: 0.9 })); await w.close()`

const entry = (path: string) => ({
  path,
  size: 1,
  mtime: 1,
  fp: "1:a:b:c",
  rating: 0,
  colorLabel: null,
  flag: null,
  keywords: []
})

/** Rewrites the catalog the way NATA would (as another app, while RONA is not looking). */
const writeCatalog = (page: Page, change: string) =>
  inFolder(
    page,
    `const h = await dir.getFileHandle(".creative-suite.json", { create: true })
     let c; try { c = JSON.parse(await (await h.getFile()).text()) } catch { c = null }
     ${change}
     const w = await h.createWritable(); await w.write(JSON.stringify(c)); await w.close()`
  )

const collections = (page: Page) =>
  inFolder<{ name: string; paths: string[] }[]>(
    page,
    `const c = JSON.parse(await (await (await dir.getFileHandle(".creative-suite.json")).getFile()).text())
     return c.collections.map(k => ({ name: k.name, paths: k.fileIds.map(id => c.files[id]?.path).sort() }))`
  )

test("NATA's sort folders show as collections, keep their members and follow NATA's changes", async ({ page }) => {
  test.setTimeout(240_000)
  await page.addInitScript(root => {
    window.showDirectoryPicker = async () =>
      (await navigator.storage.getDirectory()).getDirectoryHandle(root, { create: true })
  }, ROOT)
  await page.goto("/")
  await inFolder(page, `for await (const n of dir.keys()) await dir.removeEntry(n, { recursive: true })`)
  for (const [p, color] of [
    ["one.jpg", "#c33"],
    ["two.jpg", "#3c3"],
    ["Good/one.jpg", "#c33"],
    ["Good/two.jpg", "#3c3"],
    ["Venue/three.jpg", "#33c"]
  ])
    await inFolder(page, jpeg(p, color))
  await writeCatalog(
    page,
    `c = { app: "creative-suite", schemaVersion: 1, revision: 1, updatedAt: "2026-01-01T00:00:00.000Z",
       writer: { app: "nata-sort", version: "1" }, ext: {},
       files: { g1: ${JSON.stringify(entry("Good/one.jpg"))}, g2: ${JSON.stringify(entry("Good/two.jpg"))}, v3: ${JSON.stringify(entry("Venue/three.jpg"))} },
       collections: [{ id: "good", name: "Good", fileIds: ["g1", "g2"], createdAt: "t" },
                     { id: "venue", name: "Venue", fileIds: ["v3"], createdAt: "t" }] }`
  )

  // 1. A new project in the folder: both collections, with all their members, in the catalog and on screen.
  await page
    .getByRole("button", { name: /open folder/i })
    .first()
    .click()
  const side = page.getByRole("complementary", { name: "Catalog sidebar" })
  await expect(side.getByRole("button", { name: /^Good/ })).toContainText("2", { timeout: 60_000 })
  await expect(side.getByRole("button", { name: /^Venue/ })).toContainText("1")
  // The saves after the import land in the folder: poll until it holds the collections.
  await expect
    .poll(() => collections(page), { timeout: 15_000 })
    .toEqual([
      { name: "Good", paths: ["Good/one.jpg", "Good/two.jpg"] },
      { name: "Venue", paths: ["Venue/three.jpg"] }
    ])

  // 2. A rename in RONA reaches the catalog.
  await side.getByRole("button", { name: /^Venue/ }).click({ button: "right" })
  await page.getByRole("menuitem", { name: "Rename" }).click()
  await side.getByRole("textbox", { name: "Rename collection" }).fill("Venue picks")
  await page.keyboard.press("Enter")
  await expect.poll(() => collections(page).then(c => c.map(k => k.name))).toEqual(["Good", "Venue picks"])

  // 3. While RONA is closed, NATA sorts one more copy into Good and deletes the Venue folder's collection.
  const projectUrl = page.url()
  await page.goto("/")
  await inFolder(page, jpeg("Good/three.jpg", "#33c"))
  await writeCatalog(
    page,
    `c.files.g3 = ${JSON.stringify(entry("Good/three.jpg"))}
     c.collections = c.collections.filter(k => k.id !== "venue")
     c.collections[0].fileIds.push("g3"); c.revision += 1; c.writer = { app: "nata-sort", version: "1" }`
  )

  // 4. Reopened as a recent project: the new file is imported, Good has three photos, Venue picks is gone for good.
  await page.goto(projectUrl)
  await expect(side.getByRole("button", { name: /^Good/ })).toContainText("3", { timeout: 60_000 })
  await expect(side.getByRole("button", { name: /^Venue/ })).toHaveCount(0)
  await expect
    .poll(() => collections(page), { timeout: 15_000 })
    .toEqual([{ name: "Good", paths: ["Good/one.jpg", "Good/three.jpg", "Good/two.jpg"] }])
})
