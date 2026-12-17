/**
 * Production build, service worker active (SRS-PWA-001/003, TC-124/126): the shell, fonts, locale chunks and wasm are
 * precached or cached on first use, so after one online load the whole journey works offline with zero failed requests.
 */
import { test, expect } from "@playwright/test"

test.use({ baseURL: `http://localhost:${process.env.E2E_PORT ?? 4174}`, serviceWorkers: "allow" })

test("after the first load: offline import -> edit -> export, no failed requests", async ({ page, context }) => {
  test.setTimeout(240_000)
  const failed: string[] = []
  const errors: string[] = []
  page.on("pageerror", e => errors.push(e.message))

  await page.goto("/")
  await page.evaluate(() => navigator.serviceWorker.ready)
  await page.reload() // now controlled by the worker
  await page.waitForFunction(() => !!navigator.serviceWorker.controller)
  const caches = await page.evaluate(async () => (await window.caches.keys()).sort())
  expect(caches.some(k => k.startsWith("workbox-precache"))).toBe(true)
  // Installing the app downloads no AI model (ADR-0058).
  const models = await page.evaluate(async () => {
    const urls: string[] = []
    for (const name of await window.caches.keys())
      for (const request of await (await window.caches.open(name)).keys()) urls.push(request.url)
    return urls.filter(u => u.includes(".onnx") || u.includes("/rona-model/"))
  })
  expect(models).toEqual([])

  await context.setOffline(true)
  page.on("requestfailed", r => failed.push(`${r.method()} ${r.url()} ${r.failure()?.errorText}`))
  await page.reload()

  await page.getByRole("button", { name: /new project/i }).click()
  await page.getByRole("textbox").first().fill("offline")
  await page.getByRole("button", { name: "Create" }).click()
  await page.waitForSelector('input[type="file"]', { state: "attached" })
  await page.evaluate(async () => {
    const c = new OffscreenCanvas(800, 600)
    const ctx = c.getContext("2d")!
    ctx.fillStyle = "#c93"
    ctx.fillRect(0, 0, 800, 600)
    const blob = await c.convertToBlob({ type: "image/jpeg", quality: 0.9 })
    const dt = new DataTransfer()
    dt.items.add(new File([blob], "offline.jpg", { type: "image/jpeg" }))
    const input = document.querySelector('input[type="file"]') as HTMLInputElement
    input.files = dt.files
    input.dispatchEvent(new Event("change", { bubbles: true }))
  })
  await page
    .getByRole("button", { name: /^Import( \d+)?/ })
    .last()
    .click()
  const photo = page.getByRole("gridcell").first()
  await photo.waitFor({ timeout: 60_000 })

  await photo.dblclick()
  const exposure = page.getByRole("slider", { name: "Exposure", exact: true })
  await exposure.waitFor({ timeout: 60_000 })
  await exposure.focus()
  for (let i = 0; i < 10; i++) await page.keyboard.press("ArrowRight")

  await page.getByRole("tab", { name: /library/i }).click()
  await page.getByRole("button", { name: "Export", exact: true }).first().click()
  const dialog = page.getByRole("dialog")
  await dialog.getByRole("button", { name: /download/i }).click()
  const download = page.waitForEvent("download", { timeout: 90_000 })
  await dialog
    .getByRole("button", { name: /^Export/ })
    .last()
    .click()
  expect((await download).suggestedFilename()).toMatch(/\.jpe?g$/i)

  expect(failed).toEqual([])
  expect(errors).toEqual([])
})
