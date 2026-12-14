/**
 * Cross-browser smoke (SRS-NFR-023/027, TC-155): Firefox and Safari (WebKit) open an OPFS project, import, edit and
 * export. Chromium runs the full suite; this is the reduced set for the other engines.
 */
import { test, expect } from "@playwright/test"

test("open an OPFS project, import, edit in Develop and export a JPEG", async ({ page, browserName }) => {
  test.setTimeout(180_000)
  const errors: string[] = []
  page.on("pageerror", e => errors.push(e.message))

  await page.goto("/")
  await expect(page.getByRole("button", { name: /new project/i })).toBeVisible()
  expect(await page.evaluate(() => window.crossOriginIsolated)).toBe(true)
  await page.getByRole("button", { name: /new project/i }).click()
  await page.getByRole("textbox").first().fill(`xb-${browserName}`)
  await page.getByRole("button", { name: "Create" }).click()
  await page.waitForSelector('input[type="file"]', { state: "attached" })
  await page.evaluate(async () => {
    const c = new OffscreenCanvas(1200, 800)
    const ctx = c.getContext("2d")!
    const g = ctx.createLinearGradient(0, 0, 1200, 800)
    g.addColorStop(0, "#284")
    g.addColorStop(1, "#c93")
    ctx.fillStyle = g
    ctx.fillRect(0, 0, 1200, 800)
    const blob = await c.convertToBlob({ type: "image/jpeg", quality: 0.9 })
    const dt = new DataTransfer()
    dt.items.add(new File([blob], "xb.jpg", { type: "image/jpeg" }))
    const input = document.querySelector('input[type="file"]') as HTMLInputElement
    input.files = dt.files
    input.dispatchEvent(new Event("change", { bubbles: true }))
  })
  await page
    .getByRole("button", { name: /^Import( \d+)?/ })
    .last()
    .click()

  // Playwright's WebKit is a private context: there IndexedDB refuses Blobs and OPFS is unavailable, so a photo can
  // never be stored. What must still hold is that the app says so and does not sit on "Importing…" forever.
  const storesBlobs = await page.evaluate(
    () =>
      new Promise<boolean>(resolve => {
        const open = indexedDB.open("blob-probe", 1)
        open.onupgradeneeded = () => open.result.createObjectStore("s")
        open.onsuccess = () => {
          const tx = open.result.transaction("s", "readwrite")
          tx.objectStore("s").put(new Blob(["x"]), "k")
          tx.oncomplete = () => resolve(true)
          tx.onerror = tx.onabort = () => resolve(false)
        }
        open.onerror = () => resolve(false)
      })
  )
  const opfs = await page.evaluate(() =>
    navigator.storage
      .getDirectory()
      .then(r => r.getFileHandle("probe", { create: true }))
      .then(() => true)
      .catch(() => false)
  )
  if (!storesBlobs && !opfs) {
    await expect(page.getByText(/browser would not store the file|1 failed/i).first()).toBeVisible({
      timeout: 30_000
    })
    await expect(page.getByText("Importing 1 photos…")).toHaveCount(0)
    expect(errors).toEqual([])
    return
  }

  const photo = page.getByRole("gridcell").first()
  await photo.waitFor({ timeout: 60_000 })
  await photo.dblclick()

  const exposure = page.getByRole("slider", { name: "Exposure", exact: true })
  await exposure.waitFor({ timeout: 60_000 })
  await exposure.focus()
  for (let i = 0; i < 10; i++) await page.keyboard.press("ArrowRight")
  await expect(page.locator('[aria-label="Image viewer"] canvas').first()).toBeVisible()

  await page.getByRole("tab", { name: /library/i }).click()
  await page.getByRole("button", { name: "Export", exact: true }).first().click()
  const dialog = page.getByRole("dialog")
  await dialog.getByRole("combobox", { name: "Destination" }).click()
  await page.getByRole("option", { name: /download/i }).click()
  const download = page.waitForEvent("download", { timeout: 90_000 })
  await dialog
    .getByRole("button", { name: /^Export/ })
    .last()
    .click()
  expect((await download).suggestedFilename()).toMatch(/\.jpe?g$/i)
  expect(errors).toEqual([])
})

test("Welcome, Help, Settings and the language switch work without storage", async ({ page }) => {
  test.setTimeout(90_000)
  const errors: string[] = []
  page.on("pageerror", e => errors.push(e.message))
  await page.goto("/")
  await expect(page.getByRole("button", { name: /new project/i })).toBeVisible()
  // Help opens Settings on Shortcuts; the suite workflow is in Settings > About (design guide TopBar, RONA 2026-12-14).
  await page.getByRole("button", { name: "Keyboard shortcuts", exact: true }).click()
  await expect(
    page.getByRole("dialog", { name: "Settings" }).getByRole("tab", { name: "Shortcuts" })
  ).toHaveAttribute("aria-selected", "true")
  await page.getByRole("dialog", { name: "Settings" }).getByRole("tab", { name: "About" }).click()
  await page.getByRole("button", { name: "Suite workflow" }).click()
  await expect(page.getByRole("dialog", { name: "Suite workflow" })).toBeVisible()
  await page.keyboard.press("Escape")
  await page.keyboard.press("Escape")
  await page.getByRole("button", { name: "Settings", exact: true }).click()
  const dialog = page.getByRole("dialog", { name: "Settings" })
  await dialog.getByRole("tab", { name: "Appearance" }).click() // Settings opens on About
  await dialog.getByRole("combobox", { name: "Language" }).click()
  await page.getByRole("option", { name: "Bahasa Indonesia" }).click()
  await expect(page.getByRole("dialog", { name: "Pengaturan" })).toBeVisible()
  await expect(page.locator("html")).toHaveAttribute("lang", "id")
  expect(errors).toEqual([])
})
