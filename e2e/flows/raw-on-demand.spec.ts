/**
 * RAW on demand (ADR-0033) with the photo match (ADR-0032): an import decodes no RAW in the background, so the Library
 * shows the camera JPEG and no linear cache is written; opening the photo in Develop shows the camera JPEG view-only,
 * fits the camera look on the half-size source (ADR-0050), swaps in the AHD decode (the only one cached), and the
 * Library thumbnail then follows that look. Uses the committed Panasonic LX7 fixture on SwiftShader.
 */
import { test, expect, type Page } from "@playwright/test"
import { fileURLToPath } from "node:url"
import { imageDeltaE } from "../../src/test/support/delta-e"

const RAW = fileURLToPath(new URL("../fixtures/raw/lx7.rw2", import.meta.url))

/**
 * Decodes an image URL in the page to 160 × 90 RGBA.
 * @param page - The page.
 * @param src - The image URL.
 * @returns The pixels.
 */
async function pixelsOf(page: Page, src: string): Promise<number[]> {
  return page.evaluate(async url => {
    const img = new Image()
    img.src = url
    await img.decode()
    const c = document.createElement("canvas")
    c.width = 160
    c.height = 90
    const ctx = c.getContext("2d", { willReadFrequently: true })!
    ctx.drawImage(img, 0, 0, 160, 90)
    return Array.from(ctx.getImageData(0, 0, 160, 90).data)
  }, src)
}

/**
 * Evaluates in the app's own module instances (a long-lived dev server serves HMR'd modules as "path?t=…").
 * @param page - The page.
 * @returns The catalog's first photo: whether its match was tried, whether its thumbnail is current, its linear cache.
 */
async function state(page: Page) {
  return page.evaluate(async () => {
    const load = (p: string) =>
      import(/* @vite-ignore */ performance.getEntriesByType("resource").find(r => r.name.includes(p))?.name ?? p)
    const { useAppStore } = await load("/src/app/stores/index.ts")
    const { renderSignature } = await load("/src/core/entities/image-record/index.ts")
    const { storage } = await load("/src/core/storage/services/storage.service.ts")
    const { catalog } = useAppStore.getState()
    const img = catalog.images[0]
    return {
      tried: (img?.photoMatchVersion ?? 0) >= 1,
      thumbCurrent: img ? catalog.thumbSigs[img.id] === renderSignature(img) : false,
      linearCached: img
        ? (await storage.readAsset(catalog.projectId, "previews", `${img.id}-pv2.lin`, "preview")) !== null
        : false
    }
  })
}

test("an import decodes no RAW; opening one fits the camera look, and the Library thumbnail follows it", async ({
  page
}) => {
  test.setTimeout(240_000)
  // Resource timing keeps 250 entries by default; the app's later-loaded modules must stay findable by `load()`.
  await page.addInitScript(() => performance.setResourceTimingBufferSize(10_000))
  await page.goto("/")
  await page.getByRole("button", { name: /new project/i }).click()
  await page.getByRole("textbox").first().fill("raw-on-demand")
  await page.getByRole("button", { name: "Create" }).click()
  await page.waitForSelector('input[type="file"]', { state: "attached" })
  await page.locator('input[type="file"]').setInputFiles(RAW)
  await page
    .getByRole("button", { name: /^Import( \d+)?/ })
    .last()
    .click()
  const cell = page.getByRole("gridcell", { name: /lx7\.rw2/i })
  await cell.waitFor({ timeout: 90_000 })
  await expect(page.getByText(/Importing/)).toHaveCount(0, { timeout: 120_000 })

  // Library: the camera JPEG, and nothing decoded behind it.
  await page.waitForTimeout(4000) // NOSONAR: a negative check, nothing may decode in the background meanwhile
  expect(await state(page)).toEqual({ tried: false, thumbCurrent: false, linearCached: false })

  // Develop decodes this photo, fits its match, and caches its linear source.
  await cell.dblclick()
  await expect.poll(async () => (await state(page)).tried, { timeout: 120_000, intervals: [500] }).toBe(true)
  // The match is tried on the half-size source; wait for the AHD swap before sampling pixels.
  await expect(page.getByText(/Refining…|Preview — loading the RAW…/)).toHaveCount(0, { timeout: 120_000 })

  // Before / After of an unedited photo shows the same picture: "before" is the camera look too, not the bundled profile.
  const histogramWith = (before: boolean) =>
    page.evaluate(async on => {
      const load = (p: string) =>
        import(
          /* @vite-ignore */ performance.getEntriesByType("resource").find(r => r.name.includes(p))?.name ?? p
        )
      const { useEditorStore } = await load("/src/features/develop/stores/editor.store.ts")
      const { getHistogram } = await load("/src/features/develop/services/histogram-signal.service.ts")
      useEditorStore.getState().setBeforeAfter(on)
      await new Promise(r => setTimeout(r, 1500))
      const h = getHistogram()
      return [...h.r, ...h.g, ...h.b] as number[]
    }, before)
  const after = await histogramWith(false)
  const before = await histogramWith(true)
  await histogramWith(false)
  // "Before" skips the finishing pass that "after" runs at its defaults: measured, 8 of 2.09 M pixels differ by 1 LSB.
  // The same camera look either way means the histograms agree to within a few counts, not a different picture.
  const total = after.reduce((n, v) => n + v, 0)
  const distance = after.reduce((n, v, i) => n + Math.abs(v - before[i]), 0)
  expect(distance, `histogram L1 distance ${distance} of ${total}`).toBeLessThanOrEqual(total * 0.002)

  await page.getByRole("tab", { name: "Library" }).click()
  await expect
    .poll(() => state(page), { timeout: 60_000, intervals: [500] })
    .toEqual({
      tried: true,
      thumbCurrent: true,
      linearCached: true
    })

  const urls = await page.evaluate(async () => {
    const load = (p: string) =>
      import(/* @vite-ignore */ performance.getEntriesByType("resource").find(r => r.name.includes(p))?.name ?? p)
    const { useAppStore } = await load("/src/app/stores/index.ts")
    const { storage } = await load("/src/core/storage/services/storage.service.ts")
    const { renderSettingsPreview } = await load(
      "/src/shared/services/processing/services/preview-render.service.ts"
    )
    const { catalog } = useAppStore.getState()
    const img = catalog.images[0]
    const bundled = structuredClone(img.editSettings)
    delete bundled.cameraProfile.match
    return {
      matched: img.editSettings.cameraProfile.match !== undefined,
      camera: await storage.assetUrl(catalog.projectId, "thumbnails", `${img.id}.jpg`, "md"),
      withMatch: await renderSettingsPreview(img, img.editSettings, [], 640),
      // A preview always takes the photo's own match: the bundled look is that of the same photo without one.
      withBundled: await renderSettingsPreview({ ...img, editSettings: bundled }, bundled, [], 640)
    }
  })
  expect(urls.matched).toBe(true)
  const camera = await pixelsOf(page, urls.camera!)
  const matched = imageDeltaE(camera, await pixelsOf(page, urls.withMatch!))
  const bundled = imageDeltaE(camera, await pixelsOf(page, urls.withBundled!))
  test.info().annotations.push({ type: "photo-match", description: JSON.stringify({ matched, bundled }) })
  expect(matched.mean).toBeLessThan(bundled.mean)
})
