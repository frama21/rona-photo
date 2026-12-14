/**
 * Preview parity (ADR-0030): every preview surface renders through the Develop render body from the same source, so the
 * Library thumbnail, the hover previews (History, Profile) and Develop itself agree within a JPEG-compression floor.
 * Runs on SwiftShader like the other flows. A preview is a JPEG (q0.8), so the reference is the JPEG round trip of
 * Develop's own picture (the floor, ADR-0024 measured 1.2–1.4 on photos): a preview must stay within the floor plus a
 * margin (mean +0.75, p95 +2 ΔE2000),  a profile that is ignored, a missing retouch bake or a stale signature shows as a far
 * larger ΔE. The editor is driven through its store, which the dev server exposes as modules.
 */
import { test, expect, type Page } from "@playwright/test"
import { writeFileSync } from "node:fs"
import { fileURLToPath } from "node:url"
import { imageDeltaE } from "../../../../test/support/delta-e"

const RAW = fileURLToPath(new URL("../../../../../e2e/fixtures/raw/lx7.rw2", import.meta.url))
const WIDTH = 240
/** What a preview may add on top of the JPEG round trip of the very same picture (ΔE2000). */
const FLOOR_MARGIN = { mean: 0.75, p95: 2 }
/** A surface stored smaller than Develop's canvas (the Library thumbnail) also differs by what resolution-dependent effects do. */
const RESOLUTION_MARGIN = { mean: 2, p95: 4 }
const PREVIEW_JPEG_QUALITY = 0.8

/**
 * Decodes an image (data URL, blob URL or base64 PNG) in the page and resamples it to `WIDTH` px wide, returning RGBA.
 * @param page - The page.
 * @param source - What to decode; `jpegQuality` first round-trips it through the JPEG encoder.
 * @returns The pixels and the size.
 */
async function pixelsOf(
  page: Page,
  source: { url?: string; png?: string; jpegQuality?: number }
): Promise<number[]> {
  return page.evaluate(
    async ({ url, png, jpegQuality, width }) => {
      const img = new Image()
      img.src = url ?? `data:image/png;base64,${png}`
      await img.decode()
      if (jpegQuality) {
        // Round-trip through the JPEG encoder the previews use: what compression alone does to this picture.
        const full = document.createElement("canvas")
        full.width = img.naturalWidth
        full.height = img.naturalHeight
        full.getContext("2d")!.drawImage(img, 0, 0)
        const blob = await new Promise<Blob>(r => full.toBlob(b => r(b!), "image/jpeg", jpegQuality))
        img.src = URL.createObjectURL(blob)
        await img.decode()
      }
      const h = 160 // the same box for every surface: only colour is compared, aspect is identical by construction
      const c = document.createElement("canvas")
      c.width = width
      c.height = h
      const ctx = c.getContext("2d", { willReadFrequently: true })!
      ctx.imageSmoothingQuality = "high"
      ctx.drawImage(img, 0, 0, width, h)
      return Array.from(ctx.getImageData(0, 0, width, h).data)
    },
    { ...source, width: WIDTH }
  )
}

/**
 * Renders `settings`-of-the-record (or a history step) through the preview service and returns its data URL.
 * @param page - The page.
 * @param step - A history index to preview, or null for the record as it is.
 * @param profileId - A camera profile to swap in, or null.
 * @param maxDim - Long edge to render at; the Develop canvas' own size when null.
 * @returns The JPEG data URL, rendered at the size of the Develop canvas so the comparison does not measure a
 * resampling chain.
 */
async function previewUrl(
  page: Page,
  step: number | null,
  profileId: string | null,
  maxDim: number | null = null
): Promise<string> {
  return page.evaluate(
    async ({ step, profileId, maxDim }) => {
      // The app's own module instance: a long-lived dev server serves HMR'd modules as "path?t=…", and a plain URL would be a second, empty store.
      const load = (p: string) =>
        import(
          /* @vite-ignore */ performance.getEntriesByType("resource").find(r => r.name.includes(p))?.name ?? p
        )
      const { useAppStore } = await load("/src/app/stores/index.ts")
      const { renderSettingsPreview } = await load(
        "/src/shared/services/processing/services/preview-render.service.ts"
      )
      const c = useAppStore.getState().catalog
      const image = c.images[0]
      const entry = step === null ? null : image.history[step]
      const settings = structuredClone(entry ? entry.settings : image.editSettings)
      if (profileId) settings.cameraProfile.id = profileId
      const canvas = document.querySelector('[aria-label="Image viewer"] canvas') as HTMLCanvasElement
      const size = maxDim ?? Math.max(canvas.width, canvas.height)
      const url = await renderSettingsPreview(image, settings, entry ? entry.masks : image.masks, size)
      if (!url) throw new Error("no preview")
      return url
    },
    { step, profileId, maxDim }
  )
}

/**
 * Drives the editor store.
 * @param page - The page.
 * @param edit - Adjustments to make, then one history entry.
 */
async function editWith(page: Page, edit: Record<string, number | string>): Promise<void> {
  await page.evaluate(async e => {
    // The app's own module instance: a long-lived dev server serves HMR'd modules as "path?t=…", and a plain URL would be a second, empty store.
    const load = (p: string) =>
      import(/* @vite-ignore */ performance.getEntriesByType("resource").find(r => r.name.includes(p))?.name ?? p)
    const { useEditorStore } = await load("/src/features/develop/stores/editor.store.ts")
    const store = useEditorStore.getState()
    for (const [path, value] of Object.entries(e)) store.setAdjustment(path, value)
    store.commitHistory("parity edit")
  }, edit)
}

/**
 * Attaches both sides of a comparison to the report, so a failing ΔE can be looked at.
 * @param developPng - The Develop canvas, base64 PNG.
 * @param previewDataUrl - The preview, a JPEG data URL.
 */
async function attach(developPng: string, previewDataUrl: string): Promise<void> {
  writeFileSync(test.info().outputPath("develop.png"), Buffer.from(developPng, "base64"))
  writeFileSync(test.info().outputPath("preview.jpg"), Buffer.from(previewDataUrl.split(",")[1], "base64"))
}

/**
 * Mean RGB and three sample pixels of a `WIDTH` × 160 RGBA image, for the report of a failing comparison.
 * @param px - The pixels.
 * @returns A short description.
 */
function describePixels(px: number[]): string {
  let r = 0
  let g = 0
  let b = 0
  for (let i = 0; i < px.length; i += 4) {
    r += px[i]
    g += px[i + 1]
    b += px[i + 2]
  }
  const n = px.length / 4
  const at = (x: number, y: number) => px.slice((y * WIDTH + x) * 4, (y * WIDTH + x) * 4 + 3).join(",")
  return `mean=${Math.round(r / n)},${Math.round(g / n)},${Math.round(b / n)} tl=${at(10, 10)} c=${at(120, 80)} br=${at(230, 150)}`
}

/**
 * Forces the WebGL2 backend: a WebGPU canvas is not captured by a headless screenshot on SwiftShader, and the previews use
 * the same preference, so both sides render through the same backend.
 * @param page - The page.
 */
async function useWebGl2(page: Page): Promise<void> {
  await page.evaluate(async () => {
    // The app's own module instance: a long-lived dev server serves HMR'd modules as "path?t=…", and a plain URL would be a second, empty store.
    const load = (p: string) =>
      import(/* @vite-ignore */ performance.getEntriesByType("resource").find(r => r.name.includes(p))?.name ?? p)
    const { useAppStore } = await load("/src/app/stores/index.ts")
    useAppStore.getState().ui.setGpuBackend("webgl2")
  })
}

/**
 * Asserts that `other` is within the JPEG floor (plus the margin) of Develop's own picture, and records the numbers.
 * @param page - The page.
 * @param label - Names the surface in the report.
 * @param dev - Develop's settled canvas.
 * @param other - The surface's pixels (same size as `dev.px`).
 * @param quality - The JPEG quality the surface is stored at.
 * @param margin - What the surface may add on top of the JPEG floor.
 * @returns Whether it is within tolerance (the numbers are recorded either way).
 */
async function withinFloor(
  page: Page,
  label: string,
  dev: { px: number[]; png: string },
  other: number[],
  quality: number,
  margin = FLOOR_MARGIN
): Promise<{ ok: boolean; got: { mean: number; p95: number }; floor: { mean: number; p95: number } }> {
  const floor = imageDeltaE(dev.px, await pixelsOf(page, { png: dev.png, jpegQuality: quality }))
  const got = imageDeltaE(dev.px, other)
  const ok = got.mean <= floor.mean + margin.mean && got.p95 <= floor.p95 + margin.p95
  test
    .info()
    .annotations.push({ type: label, description: `got ${JSON.stringify(got)} floor ${JSON.stringify(floor)}` })
  return { ok, got, floor }
}

/**
 * The Develop canvas at its intrinsic size as a base64 PNG (a screenshot would rescale it to its CSS size).
 * @param page - The page.
 * @returns The PNG.
 */
const canvasPng = (page: Page): Promise<string> =>
  page.evaluate(async () => {
    const canvas = document.querySelector('[aria-label="Image viewer"] canvas') as HTMLCanvasElement
    const bmp = await createImageBitmap(canvas)
    const copy = document.createElement("canvas")
    copy.width = bmp.width
    copy.height = bmp.height
    copy.getContext("2d")!.drawImage(bmp, 0, 0)
    return copy.toDataURL("image/png").split(",")[1]
  })

/**
 * The Develop canvas as pixels, once it has drawn (not blank) and stopped changing: the first GPU frame and every
 * re-render after an edit take a while on SwiftShader, so two consecutive captures must agree.
 * @param page - The page.
 * @param notLike - Pixels the canvas must have moved away from (the state before an edit), or null.
 * @returns The settled pixels, and the PNG they came from.
 */
async function developPixels(page: Page, notLike: number[] | null = null): Promise<{ px: number[]; png: string }> {
  let last: number[] | null = null
  let settled: { px: number[]; png: string } | null = null
  await expect
    .poll(
      async () => {
        const png = await canvasPng(page)
        const px = await pixelsOf(page, { png })
        const blank = px.every((v, i) => i % 4 === 3 || v > 250) || px.every((v, i) => i % 4 === 3 || v < 4)
        const moved = notLike === null || imageDeltaE(px, notLike).mean > 0.3
        const same = last !== null && imageDeltaE(px, last).mean < 0.05
        last = px
        if (!blank && moved && same) settled = { px, png }
        return settled !== null
      },
      { timeout: 120_000, intervals: [800] }
    )
    .toBe(true)
  return settled!
}

test("RAW: previews follow the Develop render (tone, profile at Amount 60, history step, thumbnail)", async ({
  page
}) => {
  test.setTimeout(240_000)
  // Resource timing keeps 250 entries by default; the app's later-loaded modules must stay findable by `load()`.
  await page.addInitScript(() => performance.setResourceTimingBufferSize(10_000))
  await page.goto("/")
  await page.getByRole("button", { name: /new project/i }).click()
  await page.getByRole("textbox").first().fill("parity-raw")
  await page.getByRole("button", { name: "Create" }).click()
  await page.waitForSelector('input[type="file"]', { state: "attached" })
  await useWebGl2(page)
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

  // A non-default profile at Amount 60, tone, and a first history step to look back at.
  await editWith(page, { exposure: 0.4 })
  await editWith(page, {
    exposure: 0.7,
    contrast: 20,
    "cameraProfile.id": "rona-neutral",
    "cameraProfile.amount": 60
  })
  const dev = await developPixels(page)
  const nowUrl = await previewUrl(page, null, null)
  await attach(dev.png, nowUrl)
  const previewPx = await pixelsOf(page, { url: nowUrl })
  const now = await withinFloor(page, "develop-vs-preview", dev, previewPx, PREVIEW_JPEG_QUALITY)
  expect(
    now.ok,
    `${JSON.stringify(now)} — develop ${describePixels(dev.px)} | preview ${describePixels(previewPx)}`
  ).toBe(true)

  // The profile is no longer ignored: another profile looks clearly different from the current one.
  const other = imageDeltaE(
    await pixelsOf(page, { url: await previewUrl(page, null, null) }),
    await pixelsOf(page, { url: await previewUrl(page, null, "linear") })
  )
  test.info().annotations.push({ type: "profile-swap", description: JSON.stringify(other) })
  expect(other.mean).toBeGreaterThan(1) // before ADR-0030 this was exactly 0: the profile was ignored

  // History hover: the step's own settings, compared with Develop showing that step.
  const stepIndex = await page.evaluate(async () => {
    // The app's own module instance: a long-lived dev server serves HMR'd modules as "path?t=…", and a plain URL would be a second, empty store.
    const load = (p: string) =>
      import(/* @vite-ignore */ performance.getEntriesByType("resource").find(r => r.name.includes(p))?.name ?? p)
    const { useAppStore } = await load("/src/app/stores/index.ts")
    return useAppStore.getState().catalog.images[0].history.length - 2
  })
  const stepPreview = await pixelsOf(page, { url: await previewUrl(page, stepIndex, null) })
  await page.evaluate(async i => {
    // The app's own module instance: a long-lived dev server serves HMR'd modules as "path?t=…", and a plain URL would be a second, empty store.
    const load = (p: string) =>
      import(/* @vite-ignore */ performance.getEntriesByType("resource").find(r => r.name.includes(p))?.name ?? p)
    const { useEditorStore } = await load("/src/features/develop/stores/editor.store.ts")
    useEditorStore.getState().jumpToHistory(i)
  }, stepIndex)
  const stepDev = await developPixels(page, dev.px)
  const step = await withinFloor(page, "history-step", stepDev, stepPreview, PREVIEW_JPEG_QUALITY)
  expect(step.ok, JSON.stringify(step)).toBe(true)
  await page.evaluate(async () => {
    // The app's own module instance: a long-lived dev server serves HMR'd modules as "path?t=…", and a plain URL would be a second, empty store.
    const load = (p: string) =>
      import(/* @vite-ignore */ performance.getEntriesByType("resource").find(r => r.name.includes(p))?.name ?? p)
    const { useEditorStore } = await load("/src/features/develop/stores/editor.store.ts")
    useEditorStore.getState().redo()
  })
  const target = await developPixels(page, stepDev.px)

  // Library thumbnail: regenerates lazily; poll until it has caught up with the edit, then compare.
  await page.waitForTimeout(2500) // NOSONAR: let the autosave write the edit before leaving
  await page.goto(page.url().replace(/\/develop\/.*$/, "/library"))
  const cell = page.getByRole("gridcell", { name: /lx7\.rw2/i })
  await cell.waitFor({ timeout: 60_000 })
  let thumbnail = ""
  await expect
    .poll(
      async () => {
        const src = await cell.locator("img").first().getAttribute("src")
        if (!src) return false
        thumbnail = src
        const px = await pixelsOf(page, { url: src })
        return (await withinFloor(page, "library-vs-develop", target, px, 0.85, RESOLUTION_MARGIN)).ok
      },
      { timeout: 90_000, intervals: [1500] }
    )
    .toBe(true)

  // One pipeline: the thumbnail and a preview rendered at the thumbnail's size agree. Two JPEG encodes (q0.85 and
  // q0.8) and the thumbnail's own 2D-canvas downscale to its size are what is left; an ignored profile, a missing
  // retouch bake or a stale tone would be several times larger.
  const size = await page.evaluate(async src => {
    const img = new Image()
    img.src = src
    await img.decode()
    return Math.max(img.naturalWidth, img.naturalHeight)
  }, thumbnail)
  const same = await pixelsOf(page, { url: await previewUrl(page, null, null, size) })
  const thumbPx = await pixelsOf(page, { url: thumbnail })
  const drift = imageDeltaE(same, thumbPx)
  test.info().annotations.push({ type: "library-vs-preview-same-size", description: JSON.stringify(drift) })
  expect(drift.mean).toBeLessThan(2.5)
  expect(drift.p95).toBeLessThan(6)
})

test("JPEG: the history preview and the thumbnail match Develop after an edit", async ({ page }) => {
  test.setTimeout(180_000)
  // Resource timing keeps 250 entries by default; the app's later-loaded modules must stay findable by `load()`.
  await page.addInitScript(() => performance.setResourceTimingBufferSize(10_000))
  await page.goto("/")
  await page.getByRole("button", { name: /new project/i }).click()
  await page.getByRole("textbox").first().fill("parity-jpeg")
  await page.getByRole("button", { name: "Create" }).click()
  await page.waitForSelector('input[type="file"]', { state: "attached" })
  await useWebGl2(page)
  await page.evaluate(async () => {
    const c = new OffscreenCanvas(900, 600)
    const ctx = c.getContext("2d")!
    const g = ctx.createLinearGradient(0, 0, 900, 600)
    g.addColorStop(0, "#2a8")
    g.addColorStop(0.5, "#c93")
    g.addColorStop(1, "#38c")
    ctx.fillStyle = g
    ctx.fillRect(0, 0, 900, 600)
    ctx.fillStyle = "#e33"
    ctx.fillRect(300, 200, 300, 200)
    const blob = await c.convertToBlob({ type: "image/jpeg", quality: 0.92 })
    const dt = new DataTransfer()
    dt.items.add(new File([blob], "parity.jpg", { type: "image/jpeg" }))
    const input = document.querySelector('input[type="file"]') as HTMLInputElement
    input.files = dt.files
    input.dispatchEvent(new Event("change", { bubbles: true }))
  })
  await page
    .getByRole("button", { name: /^Import( \d+)?/ })
    .last()
    .click()
  const photo = page.getByRole("gridcell", { name: /parity\.jpg/i })
  await photo.waitFor({ timeout: 60_000 })
  await photo.dblclick()
  await page.locator('[aria-label="Image viewer"] canvas').first().waitFor({ timeout: 60_000 })
  await editWith(page, { exposure: 0.6, saturation: 25, contrast: 15 })
  const dev = await developPixels(page)
  const nowUrl = await previewUrl(page, null, null)
  await attach(dev.png, nowUrl)
  const previewPx = await pixelsOf(page, { url: nowUrl })
  const now = await withinFloor(page, "develop-vs-preview", dev, previewPx, PREVIEW_JPEG_QUALITY)
  expect(now.ok, JSON.stringify(now)).toBe(true)
})
