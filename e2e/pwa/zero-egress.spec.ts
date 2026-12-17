/**
 * Zero egress (SRS-NFR-011, TC-143): nothing the user's photos or edits touch — import, develop,
 * an AI operation, export — ever leaves the device. Every network request during that journey is
 * recorded and must resolve to the page's own origin (or `data:`/`blob:`, which never hit the wire).
 * Runs on the production build (`bun run preview`), not the dev server, so HMR's own websocket traffic
 * doesn't need special-casing.
 */
import { test, expect } from "@playwright/test"

test.use({ baseURL: `http://localhost:${process.env.E2E_PORT ?? 4174}` })

test("import -> edit -> AI Auto-Enhance -> export makes no cross-origin request", async ({ page }) => {
  test.setTimeout(240_000)

  const offOrigin: string[] = []
  page.on("request", req => {
    const url = req.url()
    if (url.startsWith("data:") || url.startsWith("blob:")) return
    if (new URL(url).origin !== `http://localhost:${process.env.E2E_PORT ?? 4174}`)
      offOrigin.push(`${req.method()} ${url}`)
  })
  // A CSP-blocked cross-origin request never reaches the "request" event at all (Chromium blocks it
  // before dispatch, verified against a deliberately injected fetch to a fake origin) — so this alone
  // would silently pass even if some other path tried to reach out. The console violation report is
  // what actually surfaces a blocked attempt; a real CSP regression fails one of these two checks.
  const cspViolations: string[] = []
  page.on("console", msg => {
    if (msg.text().includes("Content Security Policy")) cspViolations.push(msg.text())
  })

  // The MCP bridge for AI agents is opt-in (ADR-0047): with it off, the page never opens a socket of any kind.
  const sockets: string[] = []
  page.on("websocket", ws => sockets.push(ws.url()))

  await page.goto("/")
  await page.getByRole("button", { name: /new project/i }).click()
  await page.getByRole("textbox").first().fill("zero-egress")
  await page.getByRole("button", { name: "Create" }).click()
  await page.waitForSelector('input[type="file"]', { state: "attached" })
  await page.evaluate(async () => {
    const c = new OffscreenCanvas(800, 600)
    const ctx = c.getContext("2d")!
    ctx.fillStyle = "#3a6"
    ctx.fillRect(0, 0, 800, 600)
    const blob = await c.convertToBlob({ type: "image/jpeg", quality: 0.9 })
    const dt = new DataTransfer()
    dt.items.add(new File([blob], "zero-egress.jpg", { type: "image/jpeg" }))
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

  // AI operation: Light panel's "Auto" fetches an ONNX model (a same-origin build asset) and runs
  // inference — the one step in the journey with its own network fetch, and the one most likely to
  // regress toward a CDN.
  const auto = page.getByRole("button", { name: "Auto", exact: true })
  await auto.click()
  await expect(auto).toBeEnabled({ timeout: 30_000 })
  // One copy of the model is kept on the device, by name and hash (ADR-0058).
  await expect
    .poll(() =>
      page.evaluate(async () => {
        const copies: string[] = []
        for (const name of await caches.keys())
          for (const request of await (await caches.open(name)).keys())
            if (request.url.includes("auto-enhance-cnn"))
              copies.push(`${name} ${new URL(request.url).pathname.replace(/[0-9a-f]{64}$/, "")}`)
        return copies
      })
    )
    .toEqual(["rona-models /rona-model/auto-enhance-cnn/"])

  await page.getByRole("tab", { name: /library/i }).click()
  await page.getByRole("button", { name: "Export", exact: true }).first().click()
  const dialog = page.getByRole("dialog")
  await dialog
    .getByRole("group", { name: "Save to" })
    .getByRole("button", { name: /Downloads/ })
    .click()
  const download = page.waitForEvent("download", { timeout: 90_000 })
  await dialog
    .getByRole("button", { name: /^Export/ })
    .last()
    .click()
  expect((await download).suggestedFilename()).toMatch(/\.jpe?g$/i)

  expect(offOrigin).toEqual([])
  expect(sockets).toEqual([])
  expect(cspViolations).toEqual([])
})
