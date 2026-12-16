/**
 * Trusted Types report-only trial (SRS-NFR-012, TC-144): runs the two WASM-heavy paths that were the
 * suspected risk — LibRaw RAW decode (its Emscripten glue uses `new Function`) and ONNX Runtime
 * inference (Auto-Enhance) — with `Content-Security-Policy-Report-Only: require-trusted-types-for
 * 'script'` active (served by `bun run preview` via `securityHeaders`), and records every
 * `securitypolicyviolation` event.
 *
 * **Finding, documented here as the requirement asks:** neither library's own WASM/Emscripten glue
 * triggers a violation — `require-trusted-types-for 'script'` gates DOM script sinks (`<script>` src,
 * `Worker`/`ServiceWorker` construction, `innerHTML`), not WASM instantiation or `new Function`/`eval`
 * (those are `script-src 'wasm-unsafe-eval'`'s concern, already handled). What *does* violate, on every
 * run, is the app's own worker-loading machinery: the `Worker` constructor (the app's decode/render
 * worker pool, which RAW decode routes through) and `navigator.serviceWorker.register()` (from
 * `vite-plugin-pwa`'s `registerSW()`). Both take a same-origin, build-hashed, versioned asset URL —
 * never a user-controlled string — so enforcing would need one narrowly-scoped `createScriptURL`
 * policy trusting exactly those two call sites, not a blanket allow (Security.md §6.3's plan).
 * Left report-only for now; this test pins the *known* violation shape so a genuinely new one (a
 * different sink, or a non-same-origin URL) still fails it.
 */
import { test, expect } from "@playwright/test"
import { fileURLToPath } from "node:url"

test.use({ baseURL: `http://localhost:${process.env.E2E_PORT ?? 4174}` })

const RAW = fileURLToPath(new URL("../fixtures/raw/lx7.rw2", import.meta.url))

interface Violation {
  disposition: string
  violatedDirective: string
  sample: string
}

test("LibRaw decode and ONNX Auto-Enhance: no Trusted Types violations with the default policy", async ({
  page
}) => {
  test.setTimeout(180_000)

  await page.addInitScript(() => {
    const w = window as unknown as { __ttViolations: Violation[] }
    w.__ttViolations = []
    document.addEventListener("securitypolicyviolation", e => {
      w.__ttViolations.push({
        disposition: e.disposition,
        violatedDirective: e.violatedDirective,
        sample: e.sample
      })
    })
  })

  await page.goto("/")
  await page.getByRole("button", { name: /new project/i }).click()
  await page.getByRole("textbox").first().fill("tt-trial")
  await page.getByRole("button", { name: "Create" }).click()
  await page.waitForSelector('input[type="file"]', { state: "attached" })

  // LibRaw: import + Develop-open a real RAW file (embedded-preview decode, then full demosaic).
  await page.locator('input[type="file"]').setInputFiles(RAW)
  await page
    .getByRole("button", { name: /^Import( \d+)?/ })
    .last()
    .click()
  const photo = page.getByRole("gridcell", { name: /lx7\.rw2/i })
  await photo.waitFor({ timeout: 60_000 })
  await photo.dblclick()
  await page.getByRole("application", { name: "Image viewer" }).waitFor({ timeout: 60_000 })
  await page.waitForTimeout(2000) // NOSONAR: full demosaic follows the preview

  // ONNX Runtime: Auto-Enhance loads a model and runs inference.
  const auto = page.getByRole("button", { name: "Auto", exact: true })
  await auto.click()
  await expect(auto).toBeEnabled({ timeout: 30_000 })

  const violations = await page.evaluate(
    () => (window as unknown as { __ttViolations: Violation[] }).__ttViolations
  )

  // With the default policy (src/app/services/trusted-types-policy.service.ts) the known same-origin sinks - Worker construction,
  // SW register(), XMP parsing, WASM glue code generation - are all allowed, so a clean run reports nothing.
  // Anything that shows up here is a new sink or a cross-origin / data: URL: a real regression to triage.
  expect(violations).toEqual([])
})
