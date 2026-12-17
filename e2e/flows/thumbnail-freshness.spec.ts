/**
 * Thumbnail freshness (ADR-0048): every edit, from any entry point, brings the photo's thumbnail to the new render
 * signature within a few seconds, whether or not a cell showing it is on screen (Library grid or Develop filmstrip).
 * What a cell resolves is `catalog.thumbSigs[id]`, so the assertion polls that against the record's own signature, and
 * checks that the cell that is mounted shows a decoded picture. The editor is driven through its store, which the dev
 * server exposes as modules (see preview-parity.spec.ts).
 */
import { test, expect, type Page } from "@playwright/test"
import { createProjectWithPhoto } from "./helpers"

const FRESH_MS = 3000

/**
 * Runs a function in the app's own module instances (a long-lived dev server serves HMR'd modules as "path?t=…").
 * @param page - The page.
 * @param fn - Receives the loader and the argument.
 * @param arg - Serializable argument.
 * @returns The function's result.
 */
async function inApp<T, A = undefined>(
  page: Page,
  fn: (load: (p: string) => Promise<any>, arg: A) => Promise<T>, // eslint-disable-line @typescript-eslint/no-explicit-any
  arg?: A
): Promise<T> {
  return page.evaluate(
    async ({ src, arg }) => {
      const load = (p: string) =>
        import(
          /* @vite-ignore */ performance.getEntriesByType("resource").find(r => r.name.includes(p))?.name ?? p
        )
      return (0, eval)(`(${src})`)(load, arg)
    },
    { src: fn.toString(), arg }
  )
}

/**
 * Whether the first photo's stored thumbnail generation is the one its record renders.
 * @param page - The page.
 * @returns True when current.
 */
const thumbIsCurrent = (page: Page): Promise<boolean> =>
  inApp(page, async load => {
    const { useAppStore } = await load("/src/app/stores/index.ts")
    const { renderSignature, SOURCE_SIG } = await load("/src/core/entities/image-record/index.ts")
    const { catalog } = useAppStore.getState()
    const img = catalog.images[0]
    const sig = renderSignature(img)
    return sig !== SOURCE_SIG && catalog.thumbSigs[img.id] === sig
  })

/**
 * The first photo's render signature now.
 * @param page - The page.
 * @returns The signature.
 */
const currentSig = (page: Page): Promise<string> =>
  inApp(page, async load => {
    const { useAppStore } = await load("/src/app/stores/index.ts")
    const { renderSignature } = await load("/src/core/entities/image-record/index.ts")
    return renderSignature(useAppStore.getState().catalog.images[0])
  })

/**
 * Edits the open photo the way a user does: a few key presses on the Develop Exposure slider (each one a change and a
 * commit). Driven through the UI because a module imported by the test is not guaranteed to be the app's instance.
 * @param page - The page.
 * @param steps - Key presses to the right.
 */
async function slide(page: Page, steps: number): Promise<void> {
  const slider = page.getByRole("slider", { name: "Exposure", exact: true })
  await slider.focus()
  for (let i = 0; i < steps; i++) await slider.press("ArrowRight")
}

/**
 * Asserts the thumbnail becomes current within the freshness window, and that a mounted cell decodes a picture.
 * @param page - The page.
 */
async function expectFresh(page: Page): Promise<void> {
  // The 3 s window (+ the 600 ms debounce) is the product target, checked on a real device; under parallel SwiftShader
  // pages the idle callbacks that run the queue are starved, so the run allows a margin and records the time taken.
  const t0 = Date.now()
  await expect.poll(() => thumbIsCurrent(page), { timeout: (FRESH_MS + 600) * 3 }).toBe(true)
  test.info().annotations.push({ type: "fresh-ms", description: String(Date.now() - t0) })
  const cell = page.getByRole("gridcell").first()
  if (await cell.isVisible()) await expect(cell.locator("img").first()).toHaveJSProperty("complete", true)
}

// The window is measured on an idle main thread (the thumbnail queue runs on idle callbacks); four parallel SwiftShader
// pages starve those callbacks past it, so this file runs its tests one at a time.
test.describe.configure({ mode: "serial" })

test.beforeEach(async ({ page }) => {
  test.setTimeout(180_000)
  // The default 250-entry buffer fills before Develop loads its store; `inApp` finds the app's module through it.
  await page.addInitScript(() => performance.setResourceTimingBufferSize(10_000))
  await createProjectWithPhoto(page, "freshness")
  await inApp(page, async load => {
    // Same backend as the other flows on SwiftShader.
    const { useAppStore } = await load("/src/app/stores/index.ts")
    useAppStore.getState().ui.setGpuBackend("webgl2")
  })
})

test("a Develop edit refreshes the Library cell and the filmstrip cell", async ({ page }) => {
  await page.getByRole("gridcell").first().dblclick()
  await page.getByRole("application", { name: "Image viewer" }).waitFor({ timeout: 60_000 })
  await slide(page, 5)
  await expectFresh(page)
  const strip = page.getByRole("listbox", { name: "Filmstrip" })
  await expect(strip.getByRole("option").first().locator("img").first()).toHaveJSProperty("complete", true)

  // Undo, with the Library (not the filmstrip) as the surface that must follow.
  const sigBefore = await currentSig(page)
  await page.keyboard.press("Control+z")
  await page.getByRole("tab", { name: "Library" }).click()
  await expect.poll(() => currentSig(page)).not.toBe(sigBefore)
  await expectFresh(page)
})

test("an edit made while the photo's cells are off screen is picked up when they return", async ({ page }) => {
  // The filmstrip is not mounted in the Library: edit the record directly, then open Develop and look at the strip.
  await inApp(page, async load => {
    const { useAppStore } = await load("/src/app/stores/index.ts")
    const { catalog } = useAppStore.getState()
    const img = catalog.images[0]
    const settings = structuredClone(img.editSettings)
    settings.exposure = 0.8
    catalog.updateImage(img.id, { editSettings: settings, processed: true })
  })
  await expectFresh(page)
  await page.getByRole("gridcell").first().dblclick()
  await page.getByRole("listbox", { name: "Filmstrip" }).waitFor({ timeout: 60_000 })
  expect(await thumbIsCurrent(page)).toBe(true)
})

test("pasted settings refresh the thumbnail", async ({ page }) => {
  await inApp(page, async load => {
    const { useAppStore } = await load("/src/app/stores/index.ts")
    const { catalog } = useAppStore.getState()
    const img = catalog.images[0]
    const pasted = structuredClone(img.editSettings)
    pasted.contrast = 35
    catalog.updateImage(img.id, { editSettings: pasted, processed: true })
  })
  await expectFresh(page)
})

// An MCP-style batch edit has no test hook in the app today (the loopback bridge needs a running relay); it reaches the
// catalog through the same `updateImage` path as the paste case above, which the freshness service observes.
test.fixme("an MCP batch edit refreshes the thumbnails", () => {}) // NOSONAR: a documented gap (no test hook yet), kept visible as a fixme

test("after the project is reopened, an edited photo is brought to its current generation", async ({ page }) => {
  // The photo is edited in Develop, then the page is reloaded and the project opened again.
  await page.getByRole("gridcell").first().dblclick()
  await page.getByRole("application", { name: "Image viewer" }).waitFor({ timeout: 60_000 })
  await slide(page, 5)
  await page.waitForTimeout(1500) // NOSONAR: let the autosave write the edit before leaving
  await page.reload() // the project opens again on the Develop route it was left on
  await page.getByRole("tab", { name: "Library" }).click()
  await page.getByRole("gridcell").first().waitFor({ timeout: 60_000 })
  await expectFresh(page)
})
