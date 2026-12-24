/**
 * Every photo format RONA decodes itself, in the running app: JPEG XL, JPEG 2000, 16-bit TIFF, JFIF and a DNG whose raw
 * data is JPEG XL (ADR-0059). Import -> Library -> Develop -> edit -> export, damaged files, and the notice of a RAW
 * shown from the camera's own JPEG. The files are synthetic and small; runs on SwiftShader like the other flows.
 */
import { test, expect, type Page } from "@playwright/test"
import { readFileSync } from "node:fs"
import { fileURLToPath } from "node:url"
import { buildDng, type BuilderTag } from "../../src/core/codecs/tests/unit-test/helpers/dng-builder"
import { tiffFile } from "../../src/core/codecs/tests/unit-test/helpers/tiff-builder"

const fixture = (name: string) =>
  readFileSync(fileURLToPath(new URL(`../../src/test/fixtures/photo-formats/${name}`, import.meta.url)))
const file = (name: string, data: Uint8Array | ArrayBuffer) => ({
  name,
  mimeType: "application/octet-stream",
  buffer: Buffer.from(data as ArrayBuffer)
})

/** A 512 x 512 RGGB raw of four JPEG XL tiles. */
function jxlDng(tile: Uint8Array): ArrayBuffer {
  const extra: BuilderTag[] = [
    [271, 2, [...Buffer.from("RONA\0")]],
    [272, 2, [...Buffer.from("Synthetic\0")]],
    [33421, 3, [2, 2]],
    [33422, 1, [0, 1, 1, 2]],
    [50717, 4, [65535]]
  ]
  return buildDng({ width: 512, height: 512, tile: [256, 256], blocks: [tile, tile, tile, tile], extra })
}

/** A JPEG big enough to count as a camera preview, made in the page. */
async function previewJpeg(page: Page): Promise<Uint8Array> {
  const bytes = await page.evaluate(async () => {
    const c = new OffscreenCanvas(900, 600)
    const ctx = c.getContext("2d")!
    for (let y = 0; y < 600; y += 10)
      for (let x = 0; x < 900; x += 10) {
        ctx.fillStyle = `rgb(${(x * 7) % 256} ${(y * 5) % 256} ${(x + y) % 256})`
        ctx.fillRect(x, y, 10, 10)
      }
    return [...new Uint8Array(await (await c.convertToBlob({ type: "image/jpeg", quality: 0.95 })).arrayBuffer())]
  })
  return Uint8Array.from(bytes)
}

async function newProject(page: Page): Promise<void> {
  await page.goto("/")
  await page.getByRole("button", { name: /new project/i }).click()
  await page.getByRole("textbox").first().fill("formats")
  await page.getByRole("button", { name: "Create" }).click()
  await page.waitForSelector('input[type="file"]', { state: "attached" })
}

async function importFiles(page: Page, files: ReturnType<typeof file>[]): Promise<void> {
  await page.locator('input[type="file"]').setInputFiles(files)
  await page
    .getByRole("button", { name: /^Import( \d+)?/ })
    .last()
    .click()
  await expect(page.getByRole("gridcell")).toHaveCount(files.length, { timeout: 90_000 })
}

const cell = (page: Page, name: string) =>
  page.getByRole("gridcell", { name: new RegExp(name.replace(".", "\\."), "i") })
const canvasShot = (page: Page) => page.locator('[aria-label="Image viewer"] canvas').first().screenshot()

test("each format imports, opens in Develop, reacts to an edit and exports", async ({ page }) => {
  test.setTimeout(240_000)
  const errors: string[] = []
  page.on("pageerror", e => errors.push(e.message))
  await newProject(page)
  const ramp = Array.from({ length: 96 * 64 * 3 }, (_, i) => (i * 11) % 65536)
  const files = [
    file("lossless.jxl", fixture("jxl/orient6.jxl")),
    file("grey.jxl", fixture("jxl/ramp16.jxl")),
    file("colour.jp2", fixture("jp2/rgb8.jp2")),
    file("grey.j2k", fixture("jp2/grey16.j2k")),
    file("deep.tiff", tiffFile({ width: 96, height: 64, samples: ramp })),
    file("camera.jfif", await previewJpeg(page)),
    file("phone.dng", jxlDng(fixture("jxl/ramp16.jxl")))
  ]
  await importFiles(page, files)

  for (const { name } of files) {
    const photo = cell(page, name)
    await expect(photo.locator("img").first(), name).toBeVisible({ timeout: 60_000 })
    await photo.dblclick()
    const exposure = page.getByRole("slider", { name: "Exposure", exact: true })
    await exposure.waitFor({ timeout: 60_000 })
    const before = await expect
      .poll(async () => (await canvasShot(page)).length, { timeout: 60_000 })
      .toBeGreaterThan(500)
      .then(() => canvasShot(page))
    await expect(page.getByText("Shown from the camera's preview"), name).toHaveCount(0)
    await exposure.focus()
    for (let i = 0; i < 20; i++) await page.keyboard.press("ArrowRight")
    await expect
      .poll(async () => !(await canvasShot(page)).equals(before), { timeout: 30_000, message: name })
      .toBe(true)

    await page.getByRole("button", { name: "Export", exact: true }).first().click()
    const dialog = page.getByRole("dialog")
    await dialog.waitFor()
    await dialog.getByRole("button", { name: /download/i }).click()
    const download = page.waitForEvent("download", { timeout: 90_000 })
    await dialog
      .getByRole("button", { name: /^Export/ })
      .last()
      .click()
    expect((await download).suggestedFilename()).toMatch(/\.jpe?g$/i)
    await expect(dialog).toHaveCount(0, { timeout: 30_000 })
    await page.getByRole("tab", { name: /library/i }).click()
  }
  expect(errors).toEqual([])
})

test("a damaged file is reported, and a RAW without readable data says it shows the camera's JPEG", async ({
  page
}) => {
  test.setTimeout(180_000)
  const errors: string[] = []
  page.on("pageerror", e => errors.push(e.message))
  await newProject(page)
  const broken = new Uint8Array(jxlDng(fixture("jxl/grey14.jxl"))) // tiles of the wrong size
  await importFiles(page, [
    file("cut.jxl", fixture("jxl/orient6.jxl").subarray(0, 900)),
    file("cut.jp2", fixture("jp2/rgb8.jp2").subarray(0, 700)),
    file("fallback.dng", Buffer.concat([broken, await previewJpeg(page)]))
  ])
  await expect(cell(page, "cut.jxl")).toContainText("Preview unavailable")
  await expect(cell(page, "cut.jp2")).toContainText("Preview unavailable")

  await cell(page, "fallback.dng").dblclick()
  const notice = page.getByRole("status").filter({ hasText: "Shown from the camera's preview" })
  await expect(notice).toBeVisible({ timeout: 60_000 })
  // On a phone the top bar and the small histogram float over the page: the notice must clear both.
  await page.setViewportSize({ width: 390, height: 844 })
  await expect
    .poll(() =>
      notice.evaluate(el => {
        const { left, top, width, height } = el.getBoundingClientRect()
        const points = [0.05, 0.5, 0.95].map(x => document.elementFromPoint(left + width * x, top + height / 2))
        return points.every(p => el.contains(p))
      })
    )
    .toBe(true)
  expect(errors).toEqual([])
})
