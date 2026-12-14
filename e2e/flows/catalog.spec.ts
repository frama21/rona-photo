/** Shared catalog (E2-4, ADR-0045): an old folder project (only .rona-db.json) gets `.creative-suite.json`, and a file
 *  moved into a subfolder keeps its rating. The "picked folder" is a folder in the browser's private file system. */
import { test, expect, type Page } from "@playwright/test"

const ROOT = "e2e-catalog"

/** Makes `showDirectoryPicker` hand out the test folder (a fresh one on the first call of the test). */
async function pickTestFolder(page: Page) {
  await page.addInitScript(root => {
    window.showDirectoryPicker = async () => {
      const opfs = await navigator.storage.getDirectory()
      return opfs.getDirectoryHandle(root, { create: true })
    }
  }, ROOT)
}

/** Runs `fn(dir)` against the test folder inside the page. */
const inFolder = <T>(page: Page, fn: string, arg?: unknown): Promise<T> =>
  page.evaluate(
    async ([root, body, a]) => {
      const dir = await (
        await navigator.storage.getDirectory()
      ).getDirectoryHandle(root as string, { create: true })
      return new Function("dir", "arg", `return (async () => { ${body as string} })()`)(dir, a)
    },
    [ROOT, fn, arg]
  ) as Promise<T>

const readCatalog = (page: Page) =>
  inFolder<{ files: Record<string, { path: string; rating: number }>; writer: { app: string } } | null>(
    page,
    `try { return JSON.parse(await (await (await dir.getFileHandle(".creative-suite.json")).getFile()).text()) } catch { return null }`
  )

async function openFolder(page: Page) {
  await page.goto("/")
  await page
    .getByRole("button", { name: /open folder/i })
    .first()
    .click()
}

test("an old project gets a catalog, and a moved file keeps its rating", async ({ page }) => {
  test.setTimeout(180_000)
  await pickTestFolder(page)
  await page.goto("/")
  await inFolder(
    page,
    `for await (const n of dir.keys()) await dir.removeEntry(n, { recursive: true })
     const c = new OffscreenCanvas(1200, 800); const x = c.getContext("2d"); x.fillStyle = "#c93"; x.fillRect(0, 0, 1200, 800)
     const blob = await c.convertToBlob({ type: "image/jpeg", quality: 0.9 })
     const w = await (await dir.getFileHandle("moved.jpg", { create: true })).createWritable(); await w.write(blob); await w.close()`
  )

  // 1. A new project: import the folder, rate the photo (Shift+4).
  await openFolder(page)
  const cell = page.getByRole("gridcell").first()
  await cell.waitFor({ timeout: 60_000 })
  await cell.click()
  await page.keyboard.press("Shift+4")
  await expect(page.getByRole("gridcell", { name: /moved\.jpg, 4 stars/ })).toBeVisible()
  await expect.poll(async () => (await readCatalog(page))?.writer.app, { timeout: 15_000 }).toBe("rona-photo")

  // 2. An old project: only .rona-db.json. The catalog is created again from images[].
  await inFolder(
    page,
    `await dir.removeEntry(".creative-suite.json"); try { await dir.removeEntry(".creative-suite.json.bak") } catch {}`
  )
  await openFolder(page)
  await page.getByRole("gridcell", { name: /moved\.jpg, 4 stars/ }).waitFor({ timeout: 60_000 })
  await expect.poll(async () => Object.values((await readCatalog(page))?.files ?? {})[0]?.rating).toBe(4)

  // 3. The file moves into a subfolder outside RONA: the catalog entry follows it and the rating is kept.
  await inFolder(
    page,
    `const f = await (await dir.getFileHandle("moved.jpg")).getFile()
     const sub = await dir.getDirectoryHandle("Sorted", { create: true })
     const w = await (await sub.getFileHandle("moved.jpg", { create: true })).createWritable(); await w.write(f); await w.close()
     await dir.removeEntry("moved.jpg")`
  )
  await openFolder(page)
  await page.getByRole("gridcell", { name: /moved\.jpg, 4 stars/ }).waitFor({ timeout: 60_000 })
  await expect
    .poll(async () => Object.values((await readCatalog(page))?.files ?? {})[0]?.path)
    .toBe("Sorted/moved.jpg")
})
