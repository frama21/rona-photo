import { test, expect } from "@playwright/test"
import { createProjectWithPhoto } from "../flows/helpers"

test.use({ baseURL: `http://localhost:${process.env.E2E_PORT ?? 4174}` }) // production build

/**
 * SRS-ENG-010 / TC-104: an AI operation must not block the main thread. ONNX inference runs in ORT's proxy worker, so what
 * remains on the main thread is native (transfer, bitmap, GL) work. Production build on the software-GL harness: the
 * bound is loose on purpose (a ~420 ms first mask render is SwiftShader compiling the mask pass); tighten it with the
 * real-GPU baseline (audit F-17).
 */
test("AI subject mask: main-thread long tasks stay bounded", async ({ page }) => {
  test.setTimeout(180_000)
  await page.addInitScript(() => {
    const w = window as never as { __lt: { d: number; t: number }[]; __on: boolean }
    w.__lt = []
    w.__on = false
    new PerformanceObserver(l =>
      l.getEntries().forEach(e => w.__on && w.__lt.push({ d: Math.round(e.duration), t: Math.round(e.startTime) }))
    ).observe({ type: "longtask", buffered: true })
  })
  await createProjectWithPhoto(page, "lt")
  await page.getByRole("gridcell").first().dblclick()
  await page.getByRole("application", { name: "Image viewer" }).waitFor({ timeout: 60_000 })
  await page.waitForTimeout(2000) // NOSONAR: long-task measurement, let the viewer go idle
  await page
    .getByRole("button", { name: /masking/i })
    .first()
    .click()
  await page.evaluate(() => ((window as never as { __on: boolean }).__on = true))
  await page.getByRole("button", { name: "Create mask" }).click()
  await page.getByRole("menuitem", { name: /Select subject/ }).click()
  await expect(page.getByText(/created|failed/i).first()).toBeVisible({ timeout: 120_000 })
  await expect(page.getByText("Subject (AI) created")).toBeVisible()
  const lt = await page.evaluate(() => (window as never as { __lt: { d: number }[] }).__lt)
  test.info().annotations.push({ type: "long-tasks-ms", description: lt.map(t => t.d).join(", ") })
  expect(Math.max(0, ...lt.map(t => t.d))).toBeLessThan(700)
})
