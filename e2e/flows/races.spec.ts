/** Two things at once, in a real browser: leaving a project during an import, two exports in a row, two tabs on one
 *  project, and another photo opened while Auto is still computing. Nothing is lost and nothing lands elsewhere. */
import { test, expect, type Page } from "@playwright/test"
import { createProject, importGenerated } from "../perf/helpers"

interface SavedPhoto {
  fileName: string
  rating: number
  history: unknown[]
  editSettings: { exposure: number }
}

/** The photos of a browser-storage project as its file has them, and the names of the copies kept after a conflict. */
const onDisk = (page: Page, project: string) =>
  page.evaluate(async name => {
    const root = (await navigator.storage.getDirectory()) as never as {
      values(): AsyncIterable<FileSystemDirectoryHandle>
    }
    for await (const dir of root.values()) {
      if (dir.kind !== "directory") continue
      const file = await dir.getFileHandle("project-db.json").then(
        h => h.getFile(),
        () => null
      )
      const db = file && JSON.parse(await file.text())
      if (db?.name !== name) continue
      const files: string[] = []
      for await (const f of (dir as never as { keys(): AsyncIterable<string> }).keys()) files.push(f)
      return { images: db.images as SavedPhoto[], copies: files.filter(f => f.includes("conflict")) }
    }
    return { images: [] as SavedPhoto[], copies: [] as string[] }
  }, project)

const cells = (page: Page) => page.getByRole("gridcell")

test("closing a project during its import asks first, and the rest never reaches the next project", async ({
  page
}) => {
  test.setTimeout(240_000)
  await page.goto("/")
  await createProject(page, "first")
  await importGenerated(page, 3000, 2000, 40)
  await cells(page).first().waitFor({ timeout: 60_000 })
  const close = async () => {
    await page.getByRole("button", { name: "Project menu" }).click()
    await page.getByRole("menuitem", { name: "Close project" }).click()
  }

  // Staying keeps the import going.
  await close()
  const ask = page.getByRole("alertdialog").or(page.getByRole("dialog")).filter({ hasText: "Stop the import?" })
  await ask.getByRole("button", { name: "Cancel" }).click()
  await expect(ask).toBeHidden()
  await expect(cells(page).first()).toBeVisible()

  await close()
  await ask.getByRole("button", { name: "Stop import" }).click()
  await createProject(page, "second")
  await importGenerated(page, 640, 480, 2)
  await expect.poll(async () => (await onDisk(page, "second")).images.length, { timeout: 60_000 }).toBe(2)
  await page.waitForTimeout(3_000) // NOSONAR: time for a leftover of the first import to show up, if there were any
  const second = (await onDisk(page, "second")).images
  expect(second.map(i => i.fileName).sort()).toEqual(["synthetic-640x480-1.jpg", "synthetic-640x480-2.jpg"])
  const first = (await onDisk(page, "first")).images
  expect(first.length).toBeGreaterThan(0)
  expect(first.length).toBeLessThan(40)
  expect(first.every(i => i.fileName.startsWith("synthetic-3000x2000"))).toBe(true)
})

test("a second export waits for the first, and both deliver every file", async ({ page }) => {
  test.setTimeout(240_000)
  const files: string[] = []
  page.on("download", d => files.push(d.suggestedFilename()))
  await page.goto("/")
  await createProject(page, "exports")
  await importGenerated(page, 4032, 3024, 3)
  await expect(cells(page)).toHaveCount(3, { timeout: 60_000 })
  const exportWith = async (count: number) => {
    await cells(page).first().click()
    if (count > 1) await page.keyboard.press("ControlOrMeta+a")
    await page.getByRole("button", { name: "Export", exact: true }).first().click()
    const dialog = page.getByRole("dialog")
    await dialog.getByRole("button", { name: /download/i }).click()
    await dialog
      .getByRole("button", { name: /^Export/ })
      .last()
      .click()
    await expect(dialog).toBeHidden()
  }
  await exportWith(3)
  await exportWith(1)
  await expect.poll(() => files.length, { timeout: 120_000 }).toBe(4)
  await page.waitForTimeout(1_000) // NOSONAR: nothing more may come
  expect(files).toHaveLength(4)
  expect(new Set(files.slice(0, 3)).size).toBe(3)
})

test("two tabs on one project: neither overwrites the other without asking", async ({ page, context }) => {
  test.setTimeout(240_000)
  await page.goto("/")
  await createProject(page, "shared")
  await importGenerated(page, 640, 480, 2)
  await expect.poll(async () => (await onDisk(page, "shared")).images.length, { timeout: 60_000 }).toBe(2)
  await page.waitForTimeout(1_500) // NOSONAR: the save after the import's last thumbnail

  const other = await context.newPage()
  await other.goto("/")
  if (!(await cells(other).first().isVisible()))
    await other
      .getByRole("button", { name: /shared/ })
      .first()
      .click()
  await expect(cells(other)).toHaveCount(2, { timeout: 60_000 })

  const name = (i: number) => new RegExp(`synthetic-640x480-${i}\\.jpg`)
  const rating = async (i: number) =>
    (await onDisk(page, "shared")).images.find(p => name(i).test(p.fileName))?.rating
  await page.bringToFront()
  await page.getByRole("gridcell", { name: name(1) }).click()
  await page.keyboard.press("Shift+4")
  await expect.poll(() => rating(1), { timeout: 15_000 }).toBe(4)

  // The other tab still shows the older version and edits it.
  await other.evaluate(() => {
    Object.defineProperty(document, "visibilityState", { value: "hidden", configurable: true })
  })
  await other.getByRole("gridcell", { name: name(2) }).click()
  await other.keyboard.press("Shift+2")
  await expect(other.getByText("Project changed outside RONA")).toBeVisible({ timeout: 15_000 })
  expect(await rating(1)).toBe(4)
  expect(await rating(2)).toBe(0)

  await other.getByRole("button", { name: "Keep mine" }).click()
  await expect.poll(() => rating(2), { timeout: 15_000 }).toBe(2)
  expect((await onDisk(page, "shared")).copies).toHaveLength(1)
})

test("Auto belongs to the photo it was pressed on, whatever is opened meanwhile", async ({ page }) => {
  test.setTimeout(240_000)
  await page.goto("/")
  await createProject(page, "auto")
  await importGenerated(page, 1600, 1200, 2)
  await expect(cells(page)).toHaveCount(2, { timeout: 60_000 })
  const opened = (await cells(page).first().getAttribute("aria-label"))!.split(",")[0]
  await cells(page).first().dblclick()
  await page.getByRole("application", { name: "Image viewer" }).waitFor({ timeout: 60_000 })
  const auto = page.getByRole("button", { name: "Auto", exact: true }).first()
  await expect(auto).toBeEnabled({ timeout: 60_000 })
  await auto.click()
  await page.keyboard.press("ArrowRight")
  await page.waitForTimeout(6_000) // NOSONAR: longer than Auto and its animation take
  const photos = (await onDisk(page, "auto")).images
  expect(photos).toHaveLength(2)
  // Dropped or finished on its own photo, depending on how far it was; never on the one opened meanwhile.
  const other = photos.find(p => p.fileName !== opened)!
  expect(photos.map(p => p.fileName)).toContain(opened)
  expect(other.history).toEqual([])
  expect(other.editSettings.exposure).toBe(0)
})
