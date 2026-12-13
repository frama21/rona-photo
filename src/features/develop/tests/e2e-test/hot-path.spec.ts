/**
 * Hot-path isolation (SRS-NFR-003/008, REQ-PRF-003): dragging a slider must not re-render the viewer tree. Uses the
 * React DevTools hook (dev build) to sum React render time per commit while Exposure is dragged.
 */
import { test, expect } from "@playwright/test"
import { createProjectWithPhoto } from "../../../../../e2e/flows/helpers"

test("slider drag: React render work stays small and the viewer does not re-render per tick", async ({ page }) => {
  test.setTimeout(120_000)
  await page.addInitScript(() => {
    const w = window as never as { __react: { commits: number; ms: number; on: boolean } }
    w.__react = { commits: 0, ms: 0, on: false }
    ;(window as never as { __REACT_DEVTOOLS_GLOBAL_HOOK__: unknown }).__REACT_DEVTOOLS_GLOBAL_HOOK__ = {
      supportsFiber: true,
      renderers: new Map(),
      inject: () => 1,
      checkDCE: () => undefined,
      onCommitFiberUnmount: () => undefined,
      onPostCommitFiberRoot: () => undefined,
      onCommitFiberRoot: (_id: number, root: { current: { actualDuration?: number } }) => {
        if (!w.__react.on) return
        w.__react.commits++
        w.__react.ms += root.current.actualDuration ?? 0
      }
    }
  })
  await createProjectWithPhoto(page, "hot")
  await page.getByRole("gridcell").first().dblclick()
  await page.getByRole("application", { name: "Image viewer" }).waitFor({ timeout: 60_000 })
  const thumb = page.getByRole("slider", { name: "Exposure", exact: true })
  await thumb.waitFor({ timeout: 30_000 })
  await expect
    .poll(
      async () =>
        (await page.getByRole("application", { name: "Image viewer" }).locator("canvas").first().boundingBox())
          ?.width ?? 0
    )
    .toBeGreaterThan(50)
  await page.waitForTimeout(1000) // NOSONAR: perf measurement, let the first render go idle
  const box = (await thumb.boundingBox())!
  const cx = box.x + box.width / 2
  const cy = box.y + box.height / 2

  await page.evaluate(() => {
    const r = (window as never as { __react: { commits: number; ms: number; on: boolean } }).__react
    r.commits = 0
    r.ms = 0
    r.on = true
  })
  await page.mouse.move(cx, cy)
  await page.mouse.down()
  const steps = 40
  for (let i = 0; i <= steps; i++) {
    await page.mouse.move(cx + Math.sin((i / steps) * Math.PI * 4) * box.width * 0.35, cy)
    await page.waitForTimeout(30) // NOSONAR: perf measurement, paced pointer drag
  }
  await page.mouse.up()
  const r = await page.evaluate(() => (window as never as { __react: { commits: number; ms: number } }).__react)
  const perTick = r.ms / steps
  test.info().annotations.push({ type: "react-ms-per-tick", description: perTick.toFixed(2) })
  // Before WP-1.9 the whole Develop tree re-rendered per tick (≈ 27 ms in this harness); ≈ 10 ms after it, ≈ 2.7 ms with
  // the React Compiler on. The bound leaves room for noise but fails if the compiler or the isolation is lost.
  expect(perTick).toBeLessThan(8)
  expect(r.commits).toBeGreaterThan(0) // the hook is live
})
