/** Steps and fixtures shared by the performance specs (production build, driven through the UI). */
import { expect, type Page } from "@playwright/test"
import { appendFileSync } from "node:fs"

const BASE = `http://localhost:${process.env.E2E_PORT ?? 4174}`
export const SIZES: Record<12 | 24 | 48, readonly [number, number]> = {
  12: [4032, 3024],
  24: [6000, 4000],
  48: [8064, 6048]
}

export const median = (xs: number[]) => [...xs].sort((a, b) => a - b)[Math.floor(xs.length / 2)]
export const pct = (xs: number[], p: number) =>
  [...xs].sort((a, b) => a - b)[Math.min(xs.length - 1, Math.floor(xs.length * p))]

export async function createProject(page: Page, name: string) {
  await page.getByRole("button", { name: /new project/i }).click()
  await page.getByRole("textbox").first().fill(name)
  // Enter, not a click: on a phone the keyboard can move the button, and a missed click opens the folder picker.
  await page.getByRole("textbox").first().press("Enter")
  await page
    .getByRole("button", { name: "Import photos" })
    .or(page.getByRole("button", { name: "Close" }))
    .first()
    .waitFor()
}

/**
 * Generates `count` different photos of `w × h` in the page and imports them.
 * @param page - The page, with a project open.
 * @param w - Width.
 * @param h - Height.
 * @param count - Photos.
 */
export async function importGenerated(page: Page, w: number, h: number, count: number): Promise<void> {
  await page.evaluate(
    async ([w, h, count]) => {
      const dt = new DataTransfer()
      for (let i = 0; i < count; i++) {
        const c = new OffscreenCanvas(w, h)
        const ctx = c.getContext("2d")!
        const g = ctx.createLinearGradient(0, 0, w, h)
        const hue = i * 60 + Math.floor(i / 6) * 20 // no two photos alike: a duplicate is not imported
        g.addColorStop(0, `hsl(${hue}, 60%, 40%)`)
        g.addColorStop(1, `hsl(${hue + 120}, 60%, 60%)`)
        ctx.fillStyle = g
        ctx.fillRect(0, 0, w, h)
        for (let k = 0; k < 200; k++) {
          ctx.fillStyle = `hsl(${(k * 37) % 360}, 70%, 50%)`
          ctx.fillRect((k * 997) % w, (k * 613) % h, w / 20, h / 30)
        }
        const blob = await c.convertToBlob({ type: "image/jpeg", quality: 0.9 })
        c.width = c.height = 1
        dt.items.add(new File([blob], `synthetic-${w}x${h}-${i + 1}.jpg`, { type: "image/jpeg" }))
      }
      const input = document.querySelector('input[type="file"]') as HTMLInputElement
      input.files = dt.files
      input.dispatchEvent(new Event("change", { bubbles: true }))
    },
    [w, h, count] as const
  )
  await page
    .getByRole("button", { name: /^Import( \d+)?/ })
    .last()
    .click()
}

/**
 * New OPFS project with `count` generated photos of `w × h` imported, the share sheet stubbed.
 * @param page - The page.
 * @param w - Width.
 * @param h - Height.
 * @param count - Photos.
 */
export async function projectWith(page: Page, w: number, h: number, count: number) {
  await page.addInitScript(() => {
    Object.defineProperty(navigator, "canShare", { value: () => true, configurable: true })
    Object.defineProperty(navigator, "share", { value: async () => undefined, configurable: true })
  })
  await page.goto(`${BASE}/`)
  await page.getByRole("button", { name: /new project/i }).click()
  await page.getByRole("textbox").first().fill(`export-${w}`)
  // Enter, not a click: on a phone the keyboard can move the button, and a missed click opens the folder picker.
  await page.getByRole("textbox").first().press("Enter")
  await page.waitForSelector('input[type="file"]', { state: "attached" })
  await importGenerated(page, w, h, count)
  await expect(page.getByRole("gridcell")).toHaveCount(count, { timeout: 600_000 })
}

/**
 * Selects every photo and starts the export (Share / Save on a phone, Downloads on a desktop).
 * @param page - The page.
 * @param phone - Phone layout.
 */
export async function exportAll(page: Page, phone: boolean) {
  if (phone) {
    await page.getByRole("button", { name: "Select", exact: true }).click()
    for (const cell of await page.getByRole("gridcell").all()) await cell.click()
  } else {
    await page.getByRole("gridcell").first().click()
    await page.keyboard.press("ControlOrMeta+a")
  }
  await page.getByRole("button", { name: "Export", exact: true }).first().click()
  const dialog = page.getByRole("dialog")
  await dialog.waitFor()
  if (!phone) {
    await dialog.getByRole("button", { name: /download/i }).click()
  }
  await dialog
    .getByRole("button", { name: /^Export/ })
    .last()
    .click()
}

/**
 * Writes a 10k-image project DB into OPFS in the app's sharded format. The photos have no original files; with `missing`
 * they say so, and the app neither looks for them nor rebuilds their previews.
 */
export async function writeBigDb(page: Page, projectId: string, count: number, name: string, missing = false) {
  await page.evaluate(
    async ([id, n, nm, gone]) => {
      const root = await navigator.storage.getDirectory()
      const dir = await root.getDirectoryHandle(id as string)
      const write = async (file: string, text: string) => {
        const fh = await dir.getFileHandle(file, { create: true })
        const w = await fh.createWritable()
        await w.write(text)
        await w.close()
      }
      const def = JSON.parse(await (await (await dir.getFileHandle("project-db.json")).getFile()).text())
      const zero = def.images[0]
      const day = (i: number) => new Date(Date.UTC(2024, 0, 1 + (i % 700))).toISOString()
      const image = (i: number) => ({
        id: `00000000-0000-4000-8000-${String(i).padStart(12, "0")}`,
        fileName: `IMG_${String(i).padStart(5, "0")}.jpg`,
        relativePath: `s/IMG_${i}.jpg`,
        fileSize: 5e6,
        mimeType: "image/jpeg",
        dimensions: { width: 6000, height: 4000 },
        captureDate: day(i),
        importDate: day(i),
        exif: {
          camera: "ILCE-7M4",
          lens: "FE 35mm",
          iso: 100 * (1 + (i % 32)),
          aperture: 2.8,
          shutter: 0.004,
          focalLength: 35
        },
        rating: i % 6,
        colorLabel: ["none", "red", "yellow", "green", "blue", "purple"][i % 6],
        flag: "none",
        keywords: i % 3 ? ["Trip/Bali"] : [],
        metadata: {},
        editSettings: zero?.editSettings ?? {},
        masks: [],
        snapshots: [],
        history: [],
        historyIndex: -1,
        phash: String(i).padStart(16, "0"),
        isRaw: false,
        unsupported: false,
        missing: gone,
        processed: false
      })
      const images = Array.from({ length: n as number }, (_, i) => image(i))
      const chunks = Math.ceil((n as number) / 500)
      for (let c = 0; c < chunks; c++)
        await write(
          `images-${String(c).padStart(3, "0")}.json`,
          JSON.stringify(images.slice(c * 500, (c + 1) * 500))
        )
      await write(
        "project-db.json",
        JSON.stringify({ ...def, name: nm, images: "__rona_sharded__", imageChunks: chunks })
      )
    },
    [projectId, count, name, missing] as const
  )
}

/**
 * Names at the root of the origin's private file system (one folder per browser project).
 * @param page - The page.
 * @returns The names.
 */
export async function opfsEntries(page: Page): Promise<string[]> {
  return page.evaluate(async () => {
    const root = await navigator.storage.getDirectory()
    const names: string[] = []
    for await (const name of (root as never as { keys(): AsyncIterable<string> }).keys()) names.push(name)
    return names
  })
}

/**
 * Appends the metrics of one test to COMPARE_OUT, labelled with COMPARE_LABEL.
 * @param metrics - Metric name to value.
 */
export function record(metrics: Record<string, number | string>): void {
  const line = { label: process.env.COMPARE_LABEL ?? "unlabelled", at: new Date().toISOString(), ...metrics }
  appendFileSync(process.env.COMPARE_OUT!, `${JSON.stringify(line)}\n`)
}
