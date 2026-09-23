/**
 * Trusted Types report-only trial (SRS-NFR-012, TC-144): runs the two WASM-heavy paths that were the
 * suspected risk — LibRaw RAW decode (its Emscripten glue uses `new Function`) and ONNX Runtime
 * inference (Auto-Enhance) — with `Content-Security-Policy-Report-Only: require-trusted-types-for
 * 'script'` active (served by `pnpm preview` via `securityHeaders`), and records every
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
 * policy trusting exactly those two call sites, not a blanket allow (08-Security.md §6.3's plan).
 * Left report-only for now; this test pins the *known* violation shape so a genuinely new one (a
 * different sink, or a non-same-origin URL) still fails it.
 */
import { test, expect } from "@playwright/test"
import { fileURLToPath } from "node:url"

test.use({ baseURL: "http://localhost:4173" })

const RAW = fileURLToPath(new URL("../fixtures/raw/lx7.rw2", import.meta.url))

interface Violation {
  disposition: string
  violatedDirective: string
  sample: string
}

test("LibRaw decode and ONNX Auto-Enhance: only the known Worker/SW-register sinks report", async ({ page }) => {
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
  await page.waitForTimeout(2000) // full demosaic follows the preview

  // ONNX Runtime: Auto-Enhance loads a model and runs inference.
  const auto = page.getByRole("button", { name: "Auto", exact: true })
  await auto.click()
  await expect(auto).toBeEnabled({ timeout: 30_000 })

  const violations = await page.evaluate(
    () => (window as unknown as { __ttViolations: Violation[] }).__ttViolations
  )

  for (const v of violations) {
    expect(v.disposition).toBe("report") // never "enforce" — the trial header is report-only
    expect(v.violatedDirective).toBe("require-trusted-types-for")
    // The two known same-origin sinks: the app's own Worker constructor, or the SW register() call.
    // Neither ever carries a cross-origin or data:/blob: URL — that would be a real regression.
    expect(v.sample).toMatch(
      /^(Worker constructor|ServiceWorkerContainer register)\|(\/|http:\/\/localhost:4173\/)/
    )
  }
  // LibRaw and ONNX Runtime's own WASM/Emscripten glue contributes none of these — confirmed by their
  // absence: every violation traces to Worker construction or SW registration, never a `<script>` tag,
  // `eval`, or `new Function` call (which fall under `script-src`, not this directive, and are already
  // covered by `'wasm-unsafe-eval'` — see CONTENT_SECURITY_POLICY).
})
