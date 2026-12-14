/**
 * Export parity (ADR-0049): a photo that uses sharpening, clarity, noise reduction, grain and a refined mask exports at
 * Develop's own size looking like Develop. Before the detail scale these parameters, authored on Develop's 1920 px, were
 * applied in output pixels, so a full-resolution export covered about 3 times less of the frame with each of them. Here
 * the export is resized to Develop's 1920 px long edge, so what remains between the two pictures is the 16-bit TIFF
 * against the 8-bit canvas and the tiled full-resolution decode against Develop's preview source. Runs on SwiftShader
 * (WebGL2) like the other flows; the store is driven as in `preview-parity.spec.ts`.
 */
import { test, expect, type Page } from "@playwright/test"
import { readFileSync } from "node:fs"
import { fileURLToPath } from "node:url"
import { imageDeltaE } from "../../../../test/support/delta-e"

const RAW = fileURLToPath(new URL("../../../../../e2e/fixtures/raw/lx7.rw2", import.meta.url))
const LONG_EDGE = 1920
/** ΔE2000 budget between Develop's canvas and the export (owner, ADR-0049). */
const BUDGET = { mean: 1, p95: 3 }
/** Every STRIDE-th pixel of every STRIDE-th row is compared: full-resolution detail, a fraction of the Lab maths. */
const STRIDE = 3

/**
 * The app's own module instance (a long-lived dev server serves HMR'd modules as "path?t=…").
 * @param page - The page.
 * @param edit - Runs in the page with the stores.
 */
async function withStores(
  page: Page,
  edit: (stores: {
    editor: { getState(): Record<string, (...a: unknown[]) => unknown> & { masks: Array<{ id: string }> } }
  }) => void
): Promise<void> {
  await page.evaluate(async fn => {
    const load = (p: string) =>
      import(/* @vite-ignore */ performance.getEntriesByType("resource").find(r => r.name.includes(p))?.name ?? p)
    const { useEditorStore } = await load("/src/features/develop/stores/editor.store.ts")
    new Function("stores", `return (${fn})(stores)`)({ editor: useEditorStore })
  }, edit.toString())
}

/**
 * Raises every detail parameter and adds a refined radial mask, as one history entry.
 * @param page - The page.
 */
async function raiseDetail(page: Page): Promise<void> {
  await withStores(page, ({ editor }) => {
    const s = editor.getState()
    for (const [path, value] of Object.entries({
      "sharpening.amount": 80,
      "sharpening.radius": 2,
      "sharpening.detail": 50,
      clarity: 50,
      "noiseReduction.luminance": 50,
      "noiseReduction.color": 40,
      "grain.amount": 40,
      "grain.size": 50
    }))
      s.setAdjustment(path, value)
    s.addMask("radial")
    const mask = editor.getState().masks[0]
    s.updateMask(mask.id, { refineExpand: 40, refineSmooth: 60, feather: 70 })
    s.setMaskAdjustment(mask.id, "exposure", 0.6)
    s.commitHistory("detail parity")
  })
}

/**
 * Develop's canvas at its intrinsic size as RGBA bytes (base64), once it has stopped changing.
 * @param page - The page.
 * @returns Pixels, width and height.
 */
async function developCanvas(page: Page): Promise<{ px: Uint8Array; width: number; height: number }> {
  let last = ""
  let out: { b64: string; width: number; height: number } | null = null
  await expect
    .poll(
      async () => {
        const got = await page.evaluate(async () => {
          const canvas = document.querySelector('[aria-label="Image viewer"] canvas') as HTMLCanvasElement
          const bmp = await createImageBitmap(canvas)
          const c = document.createElement("canvas")
          c.width = bmp.width
          c.height = bmp.height
          const ctx = c.getContext("2d", { willReadFrequently: true })!
          ctx.drawImage(bmp, 0, 0)
          const data = ctx.getImageData(0, 0, c.width, c.height).data
          let bin = ""
          for (let i = 0; i < data.length; i += 0x8000) bin += String.fromCharCode(...data.subarray(i, i + 0x8000))
          return { b64: btoa(bin), width: c.width, height: c.height }
        })
        const stable = got.b64 === last && got.b64.length > 1000
        last = got.b64
        if (stable) out = got
        return stable
      },
      { timeout: 120_000, intervals: [1500] }
    )
    .toBe(true)
  return { px: new Uint8Array(Buffer.from(out!.b64, "base64")), width: out!.width, height: out!.height }
}

/**
 * Reads a baseline uncompressed 16-bit RGB TIFF (what the streaming encoder writes) into 8-bit RGBA.
 * @param bytes - The file.
 * @returns Pixels, width and height.
 */
function readTiff16(bytes: Buffer): { px: Uint8Array; width: number; height: number } {
  const le = bytes.toString("latin1", 0, 2) === "II"
  const u16 = (o: number) => (le ? bytes.readUInt16LE(o) : bytes.readUInt16BE(o))
  const u32 = (o: number) => (le ? bytes.readUInt32LE(o) : bytes.readUInt32BE(o))
  const ifd = u32(4)
  const tags = new Map<number, { type: number; count: number; at: number }>()
  for (let i = 0; i < u16(ifd); i++) {
    const e = ifd + 2 + i * 12
    tags.set(u16(e), { type: u16(e + 2), count: u32(e + 4), at: e + 8 })
  }
  const value = (tag: number): number => {
    const t = tags.get(tag)!
    return t.type === 3 ? u16(t.at) : u32(t.at)
  }
  const width = value(256)
  const height = value(257)
  const strips = tags.get(273)!
  const first = strips.count === 1 ? value(273) : u32(u32(strips.at))
  const px = new Uint8Array(width * height * 4)
  for (let i = 0; i < width * height; i++) {
    for (let c = 0; c < 3; c++) px[i * 4 + c] = Math.round(u16(first + (i * 3 + c) * 2) / 257)
    px[i * 4 + 3] = 255
  }
  return { px, width, height }
}

/**
 * Every STRIDE-th pixel of every STRIDE-th row.
 * @param img - The image.
 * @returns RGBA of the sample.
 */
function sample(img: { px: Uint8Array; width: number; height: number }): number[] {
  const out: number[] = []
  for (let y = 0; y < img.height; y += STRIDE)
    for (let x = 0; x < img.width; x += STRIDE) {
      const i = (y * img.width + x) * 4
      out.push(img.px[i], img.px[i + 1], img.px[i + 2], 255)
    }
  return out
}

test("RAW: a 1920 px export of a photo with detail edits looks like Develop", async ({ page }) => {
  test.setTimeout(420_000)
  await page.addInitScript(() => performance.setResourceTimingBufferSize(10_000))
  await page.goto("/")
  await page.getByRole("button", { name: /new project/i }).click()
  await page.getByRole("textbox").first().fill("parity-export")
  await page.getByRole("button", { name: "Create" }).click()
  await page.waitForSelector('input[type="file"]', { state: "attached" })
  // A WebGPU canvas is not captured by a headless screenshot on SwiftShader; both sides use the same backend.
  await page.evaluate(async () => {
    const load = (p: string) =>
      import(/* @vite-ignore */ performance.getEntriesByType("resource").find(r => r.name.includes(p))?.name ?? p)
    const { useAppStore } = await load("/src/app/stores/index.ts")
    useAppStore.getState().ui.setGpuBackend("webgl2")
  })
  await page.locator('input[type="file"]').setInputFiles(RAW)
  await page
    .getByRole("button", { name: /^Import( \d+)?/ })
    .last()
    .click()
  const photo = page.getByRole("gridcell", { name: /lx7\.rw2/i })
  await photo.waitFor({ timeout: 90_000 })
  await photo.dblclick()
  await page.getByRole("button", { name: "Profile", exact: true }).first().click()
  await page.getByRole("button", { name: /^RONA Color(, matched to camera)?$/ }).waitFor({ timeout: 90_000 })
  // A cold RAW shows its camera JPEG view-only, then the half-size source (ADR-0050): compare against the AHD source.
  await expect(page.getByText(/Refining…|Preview — loading the RAW…/)).toHaveCount(0, { timeout: 120_000 })

  await raiseDetail(page)
  const develop = await developCanvas(page)
  expect(Math.max(develop.width, develop.height), "Develop renders at the 1920 px preview resolution").toBe(
    LONG_EDGE
  )

  // Export: 16-bit TIFF resized to Develop's long edge, no output sharpening (the default), to the downloads.
  await page.getByRole("button", { name: "Export", exact: true }).first().click()
  const dialog = page.getByRole("dialog")
  await dialog.waitFor()
  await dialog.getByRole("group", { name: "Format" }).getByRole("button", { name: "TIFF" }).click()
  await dialog.getByRole("combobox", { name: "Bit depth" }).click()
  await page.getByRole("option", { name: "16-bit" }).click()
  await dialog.getByRole("combobox", { name: "Resize" }).click()
  await page.getByRole("option", { name: "Long edge" }).click()
  await dialog.getByRole("spinbutton", { name: "Target size in pixels" }).fill(String(LONG_EDGE))
  await dialog
    .getByRole("group", { name: "Save to" })
    .getByRole("button", { name: /Downloads/ })
    .click()
  const download = page.waitForEvent("download", { timeout: 300_000 })
  await dialog
    .getByRole("button", { name: /^Export/ })
    .last()
    .click()
  const path = await (await download).path()
  const exported = readTiff16(readFileSync(path))
  expect([exported.width, exported.height]).toEqual([develop.width, develop.height])

  const got = imageDeltaE(sample(develop), sample(exported))
  test.info().annotations.push({ type: "develop-vs-export", description: JSON.stringify(got) })
  expect(got.mean, JSON.stringify(got)).toBeLessThanOrEqual(BUDGET.mean)
  expect(got.p95, JSON.stringify(got)).toBeLessThanOrEqual(BUDGET.p95)
})
