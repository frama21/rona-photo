/**
 * Mobile batch export (ADR-0026): on a phone viewport the destination is Share / Save; three photos render one after
 * another in the worker, finished files wait in the export queue, and "Share next" walks through them with the
 * (stubbed) share sheet. One photo is made undecodable on purpose: it fails with a translated reason and the batch
 * carries on. Runs on Chromium (Pixel 7) in `flows` and on WebKit (iPhone) in `mobile-webkit`.
 */
import { test, expect, type Page } from "@playwright/test"

// A phone: touch-first, coarse pointer (Chromium here; the mobile-webkit project runs it as an iPhone).
test.use({ viewport: { width: 393, height: 852 }, hasTouch: true, isMobile: true })

/**
 * Imports three generated JPEGs.
 * @param page - The page.
 */
async function importThree(page: Page) {
  await page.waitForSelector('input[type="file"]', { state: "attached" })
  await page.evaluate(async () => {
    const dt = new DataTransfer()
    for (const [i, color] of ["#284", "#c93", "#36b"].entries()) {
      const c = new OffscreenCanvas(900, 600)
      const ctx = c.getContext("2d")!
      ctx.fillStyle = color
      ctx.fillRect(0, 0, 900, 600)
      ctx.fillStyle = "#fff"
      ctx.fillRect(100 + i * 200, 200, 150, 150)
      const blob = await c.convertToBlob({ type: "image/jpeg", quality: 0.9 })
      dt.items.add(new File([blob], `mobile-${i + 1}.jpg`, { type: "image/jpeg" }))
    }
    const input = document.querySelector('input[type="file"]') as HTMLInputElement
    input.files = dt.files
    input.dispatchEvent(new Event("change", { bubbles: true }))
  })
  await page
    .getByRole("button", { name: /^Import( \d+)?/ })
    .last()
    .click()
  await expect(page.getByRole("gridcell")).toHaveCount(3, { timeout: 60_000 })
}

/**
 * Overwrites one stored original with junk so its export fails at decode (the catalogue still lists it).
 * @param page - The page.
 * @returns Whether a file was corrupted.
 */
async function corruptOriginal(page: Page): Promise<boolean> {
  return page.evaluate(async () => {
    const walk = async (dir: FileSystemDirectoryHandle): Promise<boolean> => {
      for await (const [entry, handle] of dir as unknown as AsyncIterable<[string, FileSystemHandle]>) {
        if (handle.kind === "directory") {
          if (entry.startsWith(".")) continue
          if (await walk(handle as FileSystemDirectoryHandle)) return true
        } else if (dir.name === "originals") {
          const w = await (handle as FileSystemFileHandle).createWritable()
          await w.write(new Uint8Array([1, 2, 3, 4]))
          await w.close()
          return true
        }
      }
      return false
    }
    return walk(await navigator.storage.getDirectory())
  })
}

test("phone: batch of 3 → share each from the queue, one failure listed, batch continues", async ({ page }) => {
  test.setTimeout(180_000)
  // Stub the share sheet: record what would be shared.
  await page.addInitScript(() => {
    const shared: string[] = []
    ;(window as unknown as { __shared: string[] }).__shared = shared
    Object.defineProperty(navigator, "canShare", { value: () => true, configurable: true })
    Object.defineProperty(navigator, "share", {
      value: async (data: ShareData) => void shared.push(...(data.files ?? []).map(f => f.name)),
      configurable: true
    })
  })
  const errors: string[] = []
  page.on("pageerror", e => errors.push(e.message))
  await page.goto("/")
  // Playwright's WebKit is a private context (no OPFS, IndexedDB refuses Blobs): nothing can be imported there, so
  // the flow cannot run; it runs in full on Chromium and on a real iPhone (manual test plan).
  const canStore = await page.evaluate(() =>
    navigator.storage
      .getDirectory()
      .then(r => r.getFileHandle("probe", { create: true }))
      .then(() => true)
      .catch(() => false)
  )
  test.skip(!canStore, "no OPFS in this browser context: photos cannot be imported") // NOSONAR: conditional skip with its reason
  await page.getByRole("button", { name: /new project/i }).click()
  await page.getByRole("textbox").first().fill("mobile")
  await page.getByRole("button", { name: "Create" }).click()
  await importThree(page)

  expect(await corruptOriginal(page), "the OPFS project keeps a copy of each original").toBe(true)
  // Selection mode (the phone's way to pick several photos), all three, then export.
  await page.getByRole("button", { name: "Select", exact: true }).click()
  for (const cell of await page.getByRole("gridcell").all()) await cell.click()

  await page.getByRole("button", { name: "Export", exact: true }).first().click()
  const dialog = page.getByRole("dialog")
  await dialog.waitFor()
  await expect(dialog.getByRole("button", { name: "Share / Save" })).toHaveAttribute("aria-pressed", "true")
  await expect(dialog.getByRole("button", { name: "PNG" })).toHaveCount(0)
  await dialog
    .getByRole("button", { name: /^Export/ })
    .last()
    .click()

  // The queue sheet, by its title id (the activity card "Exporting 1 of 3…" is a region named Export… too).
  const queue = page.locator("section[aria-labelledby=export-queue-title]")
  await queue.waitFor({ timeout: 60_000 })
  const list = queue.getByRole("list", { name: "Exported photos" })
  await expect(list).toContainText("could not be decoded", { timeout: 120_000 })
  await expect(queue.getByRole("heading", { name: "Exports ready" })).toBeVisible({ timeout: 120_000 })

  // Walk through the ready files with one button.
  for (let left = 2; left > 0; left--) {
    const next = queue.getByRole("button", { name: `Share next (${left} left)` })
    await next.click()
  }
  await expect(queue.getByRole("button", { name: /Share next/ })).toHaveCount(0)
  const shared = await page.evaluate(() => (window as unknown as { __shared: string[] }).__shared)
  expect(shared).toHaveLength(2)
  expect(shared.every(n => /\.jpe?g$/i.test(n))).toBe(true)
  await queue.getByRole("button", { name: "Close and delete unsaved exports" }).click()
  await expect(queue).toHaveCount(0)
  expect(errors).toEqual([])
})
