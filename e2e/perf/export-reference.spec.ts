/**
 * Pixel reference of the export (ADR-0058, "zero loss"): the same photos, with the same edits, must come out of a new
 * build bit for bit as they came out of the old one. PRODUCTION build, driven through the UI.
 *   EXPORT_REF=/path/ref E2E_PORT=4274 pnpm exec playwright test --project=perf e2e/perf/export-reference.spec.ts --workers=1
 * The first run writes the files and their hashes to EXPORT_REF; later runs compare with them. Only pixels are hashed
 * (JPEG scan and tables, decompressed PNG, TIFF strips): dates and other metadata may differ. SwiftShader renders the
 * same bits on every run, so a difference is a change in the pipeline.
 */
import { expect, test, type Download, type Page } from "@playwright/test"
import { createHash } from "node:crypto"
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs"
import { join } from "node:path"
import { fileURLToPath } from "node:url"
import { inflateSync } from "node:zlib"
import { createProject } from "./helpers"

const REF = process.env.EXPORT_REF
const BASE = `http://localhost:${process.env.E2E_PORT ?? 4174}`
const RAW = fileURLToPath(new URL("../fixtures/raw/lx7.rw2", import.meta.url))
const PHOTOS = ["color.jpg", "geometry.jpg", "detail.jpg", "retouch.jpg", "lut.jpg", "lx7.rw2"]

/** Settings changed per photo; every group the renderer handles appears at least once. */
const EDITS: Record<string, Record<string, unknown>> = {
  "color.jpg": {
    exposure: 0.7,
    contrast: 20,
    highlights: -40,
    shadows: 35,
    whites: 10,
    blacks: -12,
    temp: 6300,
    tint: 8,
    vibrance: 25,
    saturation: 10,
    colorGrading: {
      shadows: { hue: 220, sat: 30, lum: 5 },
      midtones: { hue: 30, sat: 10, lum: 0 },
      highlights: { hue: 45, sat: 25, lum: -5 },
      global: { hue: 300, sat: 8, lum: 0 },
      blending: 60,
      balance: 10
    }
  },
  "geometry.jpg": {
    crop: {
      enabled: true,
      aspectRatio: "free",
      customRatio: [1, 1],
      angle: 3.2,
      constrainToImage: true,
      rect: { x: 0.12, y: 0.1, width: 0.7, height: 0.75 }
    },
    geometry: {
      upright: "off",
      vertical: 15,
      horizontal: -8,
      rotate: 1.5,
      aspect: 5,
      scale: 108,
      xOffset: 2,
      yOffset: -3,
      flipH: true,
      flipV: false,
      rotate90: 90
    },
    vignette: { amount: -35, midpoint: 40, feather: 60, roundness: 10 }
  },
  "detail.jpg": {
    clarity: 30,
    dehaze: 12,
    sharpening: { amount: 80, radius: 1.6, detail: 40, masking: 20 },
    noiseReduction: { luminance: 35, luminanceDetail: 50, luminanceContrast: 10, color: 30, colorDetail: 50 },
    grain: { amount: 40, size: 40, roughness: 55 }
  },
  "retouch.jpg": {
    retouch: [
      {
        mode: "clone",
        srcX: 0.2,
        srcY: 0.3,
        dstX: 0.6,
        dstY: 0.5,
        radius: 0.06,
        feather: 50,
        opacity: 100,
        id: "r1"
      },
      {
        mode: "heal",
        srcX: 0.7,
        srcY: 0.7,
        dstX: 0.3,
        dstY: 0.6,
        radius: 0.05,
        feather: 40,
        opacity: 90,
        id: "r2"
      }
    ]
  },
  "lut.jpg": { exposure: 0.2 },
  "lx7.rw2": { exposure: 0.5, highlights: -50, shadows: 40, temp: 5000, clarity: 15, monochrome: false }
}

const ADJUST = {
  exposure: 0,
  contrast: 0,
  highlights: 0,
  shadows: 0,
  whites: 0,
  blacks: 0,
  temp: 0,
  tint: 0,
  saturation: 0,
  clarity: 0
}
const MASK = { enabled: true, invert: false, density: 100, refineExpand: 0, refineSmooth: 0, combineMode: "new" }
const MASKS = [
  {
    ...MASK,
    id: "m1",
    name: "Radial",
    kind: "radial",
    cx: 0.4,
    cy: 0.5,
    rx: 0.25,
    ry: 0.2,
    angle: 20,
    feather: 60,
    refineExpand: 20,
    refineSmooth: 30,
    adjustments: { ...ADJUST, exposure: 0.8, saturation: 30 }
  },
  {
    ...MASK,
    id: "m2",
    name: "Linear",
    kind: "linear",
    x0: 0.5,
    y0: 0.1,
    x1: 0.6,
    y1: 0.6,
    adjustments: { ...ADJUST, temp: -30, contrast: 20 }
  },
  {
    ...MASK,
    id: "m3",
    name: "Brush",
    kind: "brush",
    strokes: [
      {
        points: [
          { x: 0.2, y: 0.8 },
          { x: 0.5, y: 0.7 },
          { x: 0.8, y: 0.85 }
        ],
        size: 0.12,
        feather: 50,
        flow: 80,
        erase: false
      }
    ],
    adjustments: { ...ADJUST, shadows: 50, clarity: 20 }
  }
]

test.use({
  viewport: { width: 1440, height: 900 },
  launchOptions: {
    args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"]
  }
})
test.skip(!REF, "set EXPORT_REF to the folder of the reference files")

/**
 * Hashes the pixels of an exported file and leaves its metadata out.
 * @param bytes - The file.
 * @returns A SHA-256 in hex.
 */
function pixelHash(bytes: Buffer): string {
  const hash = createHash("sha256")
  if (bytes.readUInt16BE(0) === 0xffd8) {
    let at = 2
    while (bytes[at] === 0xff && bytes[at + 1] !== 0xda) {
      const size = 2 + bytes.readUInt16BE(at + 2)
      const marker = bytes[at + 1]
      const metadata = (marker >= 0xe0 && marker <= 0xef) || marker === 0xfe
      if (!metadata) hash.update(bytes.subarray(at, at + size))
      at += size
    }
    return hash.update(bytes.subarray(at)).digest("hex")
  }
  if (bytes.toString("latin1", 1, 4) === "PNG") {
    const data: Buffer[] = []
    for (let at = 8; at < bytes.length; at += 12 + bytes.readUInt32BE(at)) {
      const body = bytes.subarray(at + 8, at + 8 + bytes.readUInt32BE(at))
      const type = bytes.toString("latin1", at + 4, at + 8)
      if (type === "IHDR") hash.update(body)
      if (type === "IDAT") data.push(body)
    }
    return hash.update(inflateSync(Buffer.concat(data))).digest("hex")
  }
  const le = bytes.toString("latin1", 0, 2) === "II"
  const u16 = (o: number) => (le ? bytes.readUInt16LE(o) : bytes.readUInt16BE(o))
  const u32 = (o: number) => (le ? bytes.readUInt32LE(o) : bytes.readUInt32BE(o))
  const ifd = u32(4)
  const tag = (id: number): number[] => {
    for (let i = 0; i < u16(ifd); i++) {
      const e = ifd + 2 + i * 12
      if (u16(e) !== id) continue
      const [read, size] = u16(e + 2) === 3 ? [u16, 2] : [u32, 4]
      const count = u32(e + 4)
      const from = count * size > 4 ? u32(e + 8) : e + 8
      return Array.from({ length: count }, (_, k) => read(from + k * size))
    }
    throw new Error(`TIFF tag ${id} is missing`)
  }
  hash.update(`${tag(256)}x${tag(257)}@${tag(258)}`)
  const sizes = tag(279)
  tag(273).forEach((from, i) => hash.update(bytes.subarray(from, from + sizes[i])))
  return hash.digest("hex")
}

/**
 * Waits until the autosave has written the last change (the word itself fades out, so only its presence counts).
 * @param page - The page.
 */
async function waitSaved(page: Page): Promise<void> {
  await page.waitForTimeout(2000) // NOSONAR: the autosave's debounce, after which the status is the new one
  await expect(page.getByText("Saved", { exact: true }).first()).toBeAttached({ timeout: 30_000 })
}

/**
 * Imports the synthetic JPEGs and the RAW.
 * @param page - The page, with an empty project open.
 */
async function importPhotos(page: Page): Promise<void> {
  const jpegs = await page.evaluate(
    async names =>
      Promise.all(
        names.map(async (name, i) => {
          const c = new OffscreenCanvas(2400, 1600)
          const ctx = c.getContext("2d")!
          const g = ctx.createLinearGradient(0, 0, 2400, 1600)
          g.addColorStop(0, `hsl(${i * 70} 60% 25%)`)
          g.addColorStop(1, `hsl(${i * 70 + 140} 70% 80%)`)
          ctx.fillStyle = g
          ctx.fillRect(0, 0, 2400, 1600)
          let s = 7 + i
          for (let k = 0; k < 1500; k++) {
            s = (Math.imul(s, 1664525) + 1013904223) >>> 0
            ctx.fillStyle = `hsl(${s % 360} 60% ${20 + ((s >> 8) % 60)}%)`
            ctx.fillRect((s >> 3) % 2400, (s >> 11) % 1600, 4 + (s % 90), 4 + ((s >> 5) % 90))
          }
          const bytes = new Uint8Array(
            await (await c.convertToBlob({ type: "image/jpeg", quality: 0.92 })).arrayBuffer()
          )
          let bin = ""
          for (let k = 0; k < bytes.length; k += 0x8000)
            bin += String.fromCharCode(...bytes.subarray(k, k + 0x8000))
          return btoa(bin)
        })
      ),
    PHOTOS.filter(n => n.endsWith(".jpg"))
  )
  await page
    .locator('input[type="file"]')
    .first()
    .setInputFiles([
      ...jpegs.map((b64, i) => ({ name: PHOTOS[i], mimeType: "image/jpeg", buffer: Buffer.from(b64, "base64") })),
      { name: "lx7.rw2", mimeType: "", buffer: readFileSync(RAW) }
    ])
  await page
    .getByRole("button", { name: /^Import( \d+)?/ })
    .last()
    .click()
  await expect(page.getByRole("gridcell")).toHaveCount(PHOTOS.length, { timeout: 120_000 })
  await expect(page.getByText(/Importing/)).toHaveCount(0, { timeout: 120_000 })
  await waitSaved(page)
}

/**
 * Writes EDITS and MASKS into the project file of the closed project.
 * @param page - The page, away from the project.
 */
async function writeEdits(page: Page): Promise<void> {
  const edited = await page.evaluate(
    async ([edits, masks]) => {
      const root = await navigator.storage.getDirectory()
      for await (const [, dir] of root as unknown as AsyncIterable<[string, FileSystemDirectoryHandle]>) {
        if (dir.kind !== "directory") continue
        const file = await dir.getFileHandle("project-db.json").catch(() => null)
        if (!file) continue
        const db = JSON.parse(await (await file.getFile()).text())
        for (const image of db.images) {
          Object.assign(image.editSettings, edits[image.fileName])
          if (image.fileName === "detail.jpg") image.masks = masks
        }
        const w = await file.createWritable()
        await w.write(JSON.stringify(db))
        await w.close()
        return db.images.length
      }
      return 0
    },
    [EDITS, MASKS] as const
  )
  expect(edited).toBe(PHOTOS.length)
}

/**
 * Exports every photo of the open project in one format and hashes the files.
 * @param page - The page, in the Library.
 * @param format - Format button.
 * @param save - Receives each file.
 */
async function exportPhotos(
  page: Page,
  format: "JPEG" | "PNG" | "TIFF",
  save: (name: string, bytes: Buffer) => void
): Promise<void> {
  await page.getByRole("gridcell").first().click()
  await page.keyboard.press("ControlOrMeta+a")
  await page.getByRole("button", { name: "Export", exact: true }).first().click()
  const dialog = page.getByRole("dialog")
  await dialog.waitFor()
  await dialog.getByRole("group", { name: "Format" }).getByRole("button", { name: format }).click()
  if (format !== "JPEG") {
    await dialog.getByRole("combobox", { name: "Bit depth" }).click()
    await page.getByRole("option", { name: "16-bit" }).click()
  }
  await dialog
    .getByRole("group", { name: "Save to" })
    .getByRole("button", { name: /Downloads/ })
    .click()
  const files: Download[] = []
  const collect = (d: Download) => files.push(d)
  page.on("download", collect)
  await dialog
    .getByRole("button", { name: /^Export/ })
    .last()
    .click()
  await expect.poll(() => files.length, { timeout: 300_000 }).toBe(PHOTOS.length)
  page.off("download", collect)
  for (const f of files) save(f.suggestedFilename(), readFileSync(await f.path()))
  await expect(dialog).toHaveCount(0)
}

test("exports are bit-identical to the reference", async ({ page }) => {
  test.setTimeout(1_200_000)
  // The grain pattern is seeded from the photo id, so ids must not be random.
  await page.addInitScript(() => {
    let n = Date.now() // unique across reloads; the seed reads only the first characters, which stay fixed
    crypto.randomUUID = () => `a0b1c2d3-0000-4000-8000-${String(n++).padStart(12, "0")}`
  })
  const hashes: Record<string, string> = {}
  const out = existsSync(join(REF!, "hashes.json")) ? test.info().outputPath("export") : REF!
  mkdirSync(out, { recursive: true })
  const run = async (pass: string) => {
    for (const format of ["JPEG", "PNG", "TIFF"] as const)
      await exportPhotos(page, format, (name, bytes) => {
        hashes[`${pass}-${name}`] = pixelHash(bytes)
        writeFileSync(join(out, `${pass}-${name}`), bytes)
      })
  }

  await page.goto(BASE)
  await createProject(page, "reference")
  await importPhotos(page)
  await run("plain")

  await waitSaved(page)
  await page.goto(BASE)
  await writeEdits(page)
  await page.getByText("reference", { exact: true }).first().click()
  // The LUT goes in through its own import, which stores the file and its hash.
  await page.getByRole("gridcell", { name: /lut\.jpg/ }).dblclick()
  await page.getByRole("button", { name: "Presets", exact: true }).first().click()
  const size = 9
  const rows = Array.from({ length: size ** 3 }, (_, i) => {
    const [r, g, b] = [i % size, Math.floor(i / size) % size, Math.floor(i / size ** 2)].map(v => v / (size - 1))
    return `${(r * 0.8 + 0.1).toFixed(5)} ${(g ** 1.2).toFixed(5)} ${(b * 0.7 + r * 0.2).toFixed(5)}`
  })
  await page.locator("#lut-file-input").setInputFiles({
    name: "warm.cube",
    mimeType: "text/plain",
    buffer: Buffer.from(`LUT_3D_SIZE ${size}\n${rows.join("\n")}\n`)
  })
  await expect(page.getByRole("button", { name: "Remove LUT warm.cube" })).toBeVisible()
  await page.keyboard.press("g")
  await page.getByRole("grid", { name: "Photo grid" }).waitFor()
  await run("edited")

  expect(Object.keys(hashes)).toHaveLength(PHOTOS.length * 6)
  for (const name of Object.keys(hashes).filter(k => k.startsWith("edited-")))
    expect(hashes[name], `${name}: the edit changed the photo`).not.toBe(hashes[name.replace("edited", "plain")])
  if (out === REF) writeFileSync(join(REF, "hashes.json"), `${JSON.stringify(hashes, null, 2)}\n`)
  else expect(hashes).toEqual(JSON.parse(readFileSync(join(REF!, "hashes.json"), "utf8")))
})
