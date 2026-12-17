/**
 * Folder mode ("Open folder") end to end: edits survive a reload, a photo added to the folder is imported, a project
 * file written from outside loses nothing, a photo from outside is copied in, and the originals are never touched. The
 * native picker cannot be driven, so it hands out a folder in the browser's private file system, filled with copies of
 * test photos.
 */
import { createHash } from "node:crypto"
import { test, expect, type Page } from "@playwright/test"

const ROOT = "e2e-folder-mode"
const DB = ".rona-db.json"

interface DbImage {
  fileName: string
  relativePath: string
  rating: number
  editedAt?: string
  editSettings: { exposure: number }
}
interface Db {
  updatedAt: string
  images: DbImage[]
}

/** Draws a noise JPEG (a different one per seed, so none looks like a duplicate) into the folder. */
const addJpeg = (page: Page, path: string, seed: number) =>
  page.evaluate(
    async ([root, to, start]) => {
      const c = new OffscreenCanvas(600, 400)
      const x = c.getContext("2d")!
      let s = start
      const rnd = () => (s = (s * 1664525 + 1013904223) % 4294967296) / 4294967296
      for (let i = 0; i < 600; i += 50)
        for (let j = 0; j < 400; j += 50) {
          x.fillStyle = `rgb(${(rnd() * 255) | 0},${(rnd() * 255) | 0},${(rnd() * 255) | 0})`
          x.fillRect(i, j, 50, 50)
        }
      let dir = await (await navigator.storage.getDirectory()).getDirectoryHandle(root, { create: true })
      const parts = to.split("/")
      for (const part of parts.slice(0, -1)) dir = await dir.getDirectoryHandle(part, { create: true })
      const w = await (await dir.getFileHandle(parts.at(-1)!, { create: true })).createWritable()
      await w.write(await c.convertToBlob({ type: "image/jpeg", quality: 0.9 }))
      await w.close()
    },
    [ROOT, path, seed] as const
  )

/** SHA-256 of every file in the folder, by path. Fails on a `.json` or `.bak` file that does not parse. */
const folderFiles = (page: Page) =>
  page.evaluate(async root => {
    const found: Record<string, string> = {}
    const walk = async (dir: FileSystemDirectoryHandle, prefix: string) => {
      for await (const [name, handle] of dir.entries()) {
        if (handle.kind === "directory") {
          await walk(handle as FileSystemDirectoryHandle, `${prefix}${name}/`)
          continue
        }
        const bytes = await (await (handle as FileSystemFileHandle).getFile()).arrayBuffer()
        if (/\.(json|bak)$/.test(name)) JSON.parse(new TextDecoder().decode(bytes))
        const digest = await crypto.subtle.digest("SHA-256", bytes)
        found[prefix + name] = Array.from(new Uint8Array(digest), b => b.toString(16).padStart(2, "0")).join("")
      }
    }
    await walk(await (await navigator.storage.getDirectory()).getDirectoryHandle(root), "")
    return found
  }, ROOT)

/** A JSON file of the folder, or null while it is not there (or is being written). */
const readJson = <T>(page: Page, name: string): Promise<T | null> =>
  page.evaluate(
    async ([root, file]) => {
      try {
        const dir = await (await navigator.storage.getDirectory()).getDirectoryHandle(root)
        return JSON.parse(await (await (await dir.getFileHandle(file)).getFile()).text())
      } catch {
        return null
      }
    },
    [ROOT, name] as const
  )

/** What the project file says about one photo. */
const inDb = async (page: Page, fileName: string) => {
  const image = (await readJson<Db>(page, DB))?.images.find(i => i.fileName === fileName)
  return image && { rating: image.rating, exposure: image.editSettings.exposure }
}

/** Writes the project file the way another app would: one photo changed, newer than what RONA holds. */
async function changeOutside(page: Page, fileName: string, exposure: number) {
  const db = (await readJson<Db>(page, DB))!
  const image = db.images.find(i => i.fileName === fileName)!
  db.updatedAt = image.editedAt = new Date().toISOString()
  image.editSettings.exposure = exposure
  await page.evaluate(
    async ([root, file, text]) => {
      const dir = await (await navigator.storage.getDirectory()).getDirectoryHandle(root)
      const w = await (await dir.getFileHandle(file)).createWritable()
      await w.write(text)
      await w.close()
    },
    [ROOT, DB, JSON.stringify(db)] as const
  )
}

const cell = (page: Page, name: RegExp) => page.getByRole("gridcell", { name })

async function openFolder(page: Page) {
  await page.goto("/")
  await page
    .getByRole("button", { name: /open folder/i })
    .first()
    .click()
  await page.getByRole("gridcell").first().waitFor({ timeout: 90_000 })
}

/** Rates the photo (Shift+digit); a click first, so it is the selected one. */
async function rate(page: Page, name: RegExp, stars: number) {
  await cell(page, name).click()
  await page.keyboard.press(`Shift+${stars}`)
  await expect(cell(page, new RegExp(`${name.source}, ${stars} stars`))).toBeVisible()
}

test("a folder project keeps its edits, takes a new photo and loses nothing to an outside write", async ({
  page
}) => {
  test.setTimeout(300_000)
  await page.addInitScript(root => {
    self.showDirectoryPicker = async () =>
      (await navigator.storage.getDirectory()).getDirectoryHandle(root, { create: true })
  }, ROOT)
  await page.route("**/__fixture/lx7.rw2", route => route.fulfill({ path: "e2e/fixtures/raw/lx7.rw2" }))
  await page.goto("/")
  await addJpeg(page, "a.jpg", 1)
  await addJpeg(page, "sub/b.jpg", 2)
  await page.evaluate(async root => {
    const dir = await (await navigator.storage.getDirectory()).getDirectoryHandle(root)
    const w = await (await dir.getFileHandle("raw.rw2", { create: true })).createWritable()
    await w.write(await (await fetch("/__fixture/lx7.rw2")).blob())
    await w.close()
  }, ROOT)
  const originals = await folderFiles(page)
  expect(Object.keys(originals).sort()).toEqual(["a.jpg", "raw.rw2", "sub/b.jpg"])
  const originalsUnchanged = async () => expect(await folderFiles(page)).toMatchObject(originals)

  // 1. Open the folder, rate two photos, edit one, wait until the project file holds it.
  await openFolder(page)
  await expect(page.getByRole("gridcell")).toHaveCount(3, { timeout: 90_000 })
  await rate(page, /a\.jpg/, 4)
  await rate(page, /raw\.rw2/, 2)
  await cell(page, /a\.jpg/).dblclick()
  await page.getByRole("application", { name: "Image viewer" }).waitFor({ timeout: 60_000 })
  const field = page.getByRole("textbox", { name: "Exposure value" })
  await field.click()
  await field.fill("1.5")
  await page.keyboard.press("Enter")
  await expect.poll(() => inDb(page, "a.jpg"), { timeout: 30_000 }).toEqual({ rating: 4, exposure: 1.5 })
  await expect(page.getByText("Saved", { exact: true }).locator("visible=true").first()).toBeVisible()
  await originalsUnchanged()

  // 2. Reload and open the folder again: the edits are there.
  await openFolder(page)
  await expect(page.getByRole("gridcell")).toHaveCount(3)
  await expect(cell(page, /a\.jpg, 4 stars/)).toBeVisible()
  await expect(cell(page, /raw\.rw2, 2 stars/)).toBeVisible()
  await cell(page, /a\.jpg/).dblclick()
  await expect(page.getByRole("slider", { name: "Exposure", exact: true })).toHaveAttribute("aria-valuenow", "1.5")

  // 3. One more photo lands in the folder and is imported from the folder, the others skipped as duplicates.
  await openFolder(page)
  await addJpeg(page, "c.jpg", 3)
  originals["c.jpg"] = (await folderFiles(page))["c.jpg"]
  await page.getByRole("button", { name: "Import photos" }).first().click()
  await page.getByRole("button", { name: "Select folder…" }).click()
  await page.getByRole("checkbox", { name: "Don't import suspected duplicates" }).check()
  await page.getByRole("button", { name: "Import 4 photos" }).click()
  await expect(page.getByRole("gridcell")).toHaveCount(4, { timeout: 60_000 })
  await expect.poll(async () => (await readJson<Db>(page, DB))?.images.length, { timeout: 30_000 }).toBe(4)
  await originalsUnchanged()

  // 4. Written from outside while open and nothing unsaved: noticed on return, and reloaded.
  await changeOutside(page, "b.jpg", -1)
  await page.evaluate(() => globalThis.document.dispatchEvent(new Event("visibilitychange")))
  await expect(page.getByText("Project updated outside RONA")).toBeVisible({ timeout: 30_000 })
  await rate(page, /c\.jpg/, 3)
  await expect.poll(() => inDb(page, "c.jpg"), { timeout: 30_000 }).toMatchObject({ rating: 3 })
  expect(await inDb(page, "b.jpg")).toEqual({ rating: 0, exposure: -1 })

  // 5. Written from outside, then edited here before anyone noticed: RONA asks and overwrites nothing.
  await changeOutside(page, "b.jpg", -2)
  await rate(page, /a\.jpg/, 5)
  await expect(page.getByText("Project changed outside RONA")).toBeVisible({ timeout: 30_000 })
  expect(await inDb(page, "b.jpg")).toEqual({ rating: 0, exposure: -2 })
  expect(await inDb(page, "a.jpg")).toEqual({ rating: 4, exposure: 1.5 })
  await page.getByRole("button", { name: "Keep mine" }).click()
  await expect.poll(() => inDb(page, "a.jpg"), { timeout: 30_000 }).toEqual({ rating: 5, exposure: 1.5 })
  const kept = Object.keys(await folderFiles(page)).filter(f => f.startsWith(".rona-db.conflict-"))
  expect(kept).toHaveLength(1)
  const other = (await readJson<Db>(page, kept[0]))!
  expect(other.images.find(i => i.fileName === "b.jpg")!.editSettings.exposure).toBe(-2)

  // Every catalog and project file parses (`folderFiles` checks), and the originals are byte for byte as they were.
  expect((await readJson<{ writer: { app: string } }>(page, ".creative-suite.json"))?.writer.app).toBe(
    "rona-photo"
  )
  await originalsUnchanged()
})

test("a photo selected from outside the folder is copied into it and opens again", async ({ page }) => {
  test.setTimeout(180_000)
  await page.addInitScript(root => {
    self.showDirectoryPicker = async () =>
      (await navigator.storage.getDirectory()).getDirectoryHandle(root, { create: true })
  }, ROOT)
  await page.goto("/")
  await addJpeg(page, "a.jpg", 1)
  const originals = await folderFiles(page)
  await openFolder(page)

  // Another photo of the same name, with its sidecar, from the file input: copied under a free name.
  const photo = await page.screenshot({ type: "jpeg" })
  const xmp = `<x:xmpmeta xmlns:x="adobe:ns:meta/"><rdf:RDF xmlns:rdf="http://www.w3.org/1999/02/22-rdf-syntax-ns#">
<rdf:Description xmlns:crs="http://ns.adobe.com/camera-raw-settings/1.0/" crs:Exposure2012="+1.00"/></rdf:RDF></x:xmpmeta>`
  await page.getByRole("button", { name: "Import photos" }).first().click()
  await page.locator("#import-file-input").setInputFiles([
    { name: "a.jpg", mimeType: "image/jpeg", buffer: photo },
    { name: "a.xmp", mimeType: "application/rdf+xml", buffer: Buffer.from(xmp) }
  ])
  await page.getByRole("button", { name: "Import 1 photo" }).click()
  await expect(page.getByRole("gridcell")).toHaveCount(2, { timeout: 60_000 })
  await expect
    .poll(async () => (await readJson<Db>(page, DB))?.images.map(i => i.relativePath), { timeout: 30_000 })
    .toEqual(["a.jpg", "a-1.jpg"])
  const after = await folderFiles(page)
  expect(after).toMatchObject(originals)
  expect(after["a-1.jpg"]).toBe(createHash("sha256").update(photo).digest("hex"))
  expect(after["a-1.xmp"]).toBe(createHash("sha256").update(xmp).digest("hex"))

  // Opened again, the copy is the original: no "not found", and its sidecar's edit is there.
  await openFolder(page)
  await expect(page.getByRole("gridcell")).toHaveCount(2)
  await cell(page, /a-1\.jpg/).dblclick()
  await expect(page.getByRole("slider", { name: "Exposure", exact: true })).toHaveAttribute("aria-valuenow", "1")
  await expect(page.getByText("Original file not found")).toBeHidden()
})
