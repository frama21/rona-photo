/**
 * Full-resolution zoom (ADR-0051): zoomed to the photo's own resolution, Develop draws tiles from the full-resolution
 * source over its 1920 px preview. At that scale (one tile pixel per photo pixel) they must be the pixels a full-size
 * export gives for the same region: same settings, masks, detail scale and halo, so the target is the 8-bit rounding of
 * the 16-bit TIFF, 2 LSB at most. Runs on SwiftShader (WebGL2) like the other flows. The photo is imported, opened and
 * exported through the real controls; the store is only used (as in `export-parity.spec.ts`) to set the edits and the
 * exact zoom and pan, because the zoom buttons only step by 1.25 and the registration needs one pixel per pixel.
 */
import { test, expect, type Page } from "@playwright/test"
import { readFileSync } from "node:fs"
import { fileURLToPath } from "node:url"

const RAW = fileURLToPath(new URL("../../../../../e2e/fixtures/raw/lx7.rw2", import.meta.url))
const LONG_EDGE = 1920
/** Largest per-channel difference (8-bit) allowed between a zoom tile and the export. */
const MAX_ABS = 2
/** Edge of the compared window, in photo pixels. */
const WINDOW = 256

/**
 * Runs `edit` in the page with the app's own editor store (a long-lived dev server serves HMR'd modules as "path?t=…").
 * @param page - The page.
 * @param arg - A value passed to `edit`.
 * @param edit - Runs in the page.
 */
async function withEditor<T>(
  page: Page,
  arg: T,
  edit: (editor: { getState(): Record<string, (...a: unknown[]) => unknown> }, arg: T) => void
): Promise<void> {
  await page.evaluate(
    async ({ fn, value }) => {
      const load = (p: string) =>
        import(
          /* @vite-ignore */ performance.getEntriesByType("resource").find(r => r.name.includes(p))?.name ?? p
        )
      const { useEditorStore } = await load("/src/features/develop/stores/editor.store.ts")
      new Function("editor", "arg", `return (${fn})(editor, arg)`)(useEditorStore, value)
    },
    { fn: edit.toString(), value: arg }
  )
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

test("RAW: zoomed to full resolution, Develop's tiles match the full-size export", async ({ page }) => {
  test.setTimeout(480_000)
  await page.addInitScript(() => performance.setResourceTimingBufferSize(10_000))
  await page.goto("/")
  await page.getByRole("button", { name: /new project/i }).click()
  await page.getByRole("textbox").first().fill("zoom-full-res")
  await page.getByRole("button", { name: "Create" }).click()
  await page.waitForSelector('input[type="file"]', { state: "attached" })
  // A WebGPU canvas is not captured by a headless screenshot on SwiftShader; the tiles use the same backend.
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

  // Detail edits, so the halo, the detail scale and the grain are all in play.
  await withEditor(page, null, editor => {
    const s = editor.getState()
    for (const [path, value] of Object.entries({
      "sharpening.amount": 80,
      "sharpening.radius": 2,
      clarity: 40,
      "noiseReduction.luminance": 40,
      "grain.amount": 30,
      "grain.size": 50
    }))
      s.setAdjustment(path, value)
    s.commitHistory("zoom parity")
  })

  // The reference: a 16-bit TIFF at the photo's own size, to the downloads.
  await page.getByRole("button", { name: "Export", exact: true }).first().click()
  const dialog = page.getByRole("dialog")
  await dialog.waitFor()
  await dialog.getByRole("group", { name: "Format" }).getByRole("button", { name: "TIFF" }).click()
  await dialog.getByRole("combobox", { name: "Bit depth" }).click()
  await page.getByRole("option", { name: "16-bit" }).click()
  await dialog.getByRole("combobox", { name: "Resize" }).click()
  await page.getByRole("option", { name: "Original" }).click()
  await dialog
    .getByRole("group", { name: "Save to" })
    .getByRole("button", { name: /Downloads/ })
    .click()
  const download = page.waitForEvent("download", { timeout: 300_000 })
  await dialog
    .getByRole("button", { name: /^Export/ })
    .last()
    .click()
  const exported = readTiff16(readFileSync(await (await download).path()))
  expect(Math.max(exported.width, exported.height), "the photo is larger than the preview").toBeGreaterThan(
    LONG_EDGE
  )
  if (await dialog.isVisible()) await page.keyboard.press("Escape")

  // Zoom to one pixel per photo pixel, with the frame on a whole pixel so tile pixels and photo pixels line up.
  const viewer = page.getByRole("application", { name: "Image viewer" })
  await withEditor(page, { fullW: exported.width, fullH: exported.height }, (editor, { fullW }) => {
    const canvas = document.querySelector('[aria-label="Image viewer"] canvas') as HTMLCanvasElement
    const stage = canvas.closest('[aria-label="Image viewer"]') as HTMLElement
    const zoom = fullW / canvas.width
    const dispW = canvas.width * zoom
    const dispH = canvas.height * zoom
    const left = Math.max(0, Math.round((dispW - stage.clientWidth) / 2))
    const top = Math.max(0, Math.round((dispH - stage.clientHeight) / 2))
    const s = editor.getState()
    s.setZoom(zoom)
    s.setPan({ x: (dispW - stage.clientWidth) / 2 - left, y: (dispH - stage.clientHeight) / 2 - top })
  })
  await expect(viewer).toBeVisible()

  // Wait until the overlay is shown and opaque over the window we compare (tiles arrive one by one).
  type Crop = { b64: string; width: number; height: number; left: number; top: number }
  let crop: Crop | null = null
  await expect
    .poll(
      async () => {
        const got = await page.evaluate(window => {
          const overlay = document.querySelector(
            '[aria-label="Image viewer"] canvas[aria-hidden="true"]'
          ) as HTMLCanvasElement | null
          if (!overlay || overlay.style.opacity !== "1") return null
          const w = Math.min(window, overlay.width)
          const h = Math.min(window, overlay.height)
          const x = Math.round((overlay.width - w) / 2)
          const y = Math.round((overlay.height - h) / 2)
          const data = overlay.getContext("2d", { willReadFrequently: true })!.getImageData(x, y, w, h).data
          for (let i = 3; i < data.length; i += 4) if (data[i] !== 255) return null
          let bin = ""
          for (let i = 0; i < data.length; i += 0x8000) bin += String.fromCharCode(...data.subarray(i, i + 0x8000))
          return {
            b64: btoa(bin),
            width: w,
            height: h,
            left: Math.round(parseFloat(overlay.style.left) * devicePixelRatio) + x,
            top: Math.round(parseFloat(overlay.style.top) * devicePixelRatio) + y
          }
        }, WINDOW)
        crop = got
        return got !== null
      },
      { timeout: 240_000, intervals: [1000] }
    )
    .toBe(true)

  // The overlay's pixel (x, y) is the photo's pixel (left + x, top + y): compare the window with the export's.
  const { b64, width, height, left, top } = crop!
  const tiles = new Uint8Array(Buffer.from(b64, "base64"))
  let maxAbs = 0
  for (let y = 0; y < height; y++)
    for (let x = 0; x < width; x++)
      for (let c = 0; c < 3; c++) {
        const a = tiles[(y * width + x) * 4 + c]
        const b = exported.px[((top + y) * exported.width + left + x) * 4 + c]
        maxAbs = Math.max(maxAbs, Math.abs(a - b))
      }
  test.info().annotations.push({ type: "zoom-vs-export", description: JSON.stringify({ maxAbs, left, top }) })
  expect(maxAbs, `window at ${left},${top}`).toBeLessThanOrEqual(MAX_ABS)
})
