/** An AI agent controls RONA (design-system foundations/Mcp.mdx, ADR-0047): the real MCP server (`node mcp/server.ts`)
 *  and an SDK client drive a folder project in the open tab. Run on the dev server: E2E_DEV_PORT=5173. */
import { existsSync } from "node:fs"
import { resolve } from "node:path"
import { connect } from "node:net"
import { Client } from "@modelcontextprotocol/sdk/client/index.js"
import { StdioClientTransport } from "@modelcontextprotocol/sdk/client/stdio.js"
import { ElicitRequestSchema } from "@modelcontextprotocol/sdk/types.js"
import { test, expect, type Page } from "@playwright/test"

// Reopened folder handles need system Google Chrome, as in catalog-collections.
const CHROME = process.env.CHROME_PATH ?? "/opt/google/chrome/chrome"
test.skip(!existsSync(CHROME), `needs Google Chrome at ${CHROME} (set CHROME_PATH)`)
test.use({ launchOptions: { executablePath: CHROME } })

const ROOT = "e2e-mcp"
// One port per Playwright worker: parallel runs (or --repeat-each) must not share the bridge.
const PORT = String(Number(process.env.E2E_MCP_PORT ?? 41183) + Number(process.env.TEST_PARALLEL_INDEX ?? 0))
const ORIGIN = `http://localhost:${process.env.E2E_DEV_PORT ?? 5174}`

/** Runs `body` against the test folder inside the page. */
const inFolder = <T>(page: Page, body: string): Promise<T> =>
  page.evaluate(
    async ([root, code]) => {
      const dir = await (await navigator.storage.getDirectory()).getDirectoryHandle(root, { create: true })
      return new Function("dir", `return (async () => { ${code} })()`)(dir)
    },
    [ROOT, body]
  ) as Promise<T>

/** A small JPEG at `path` in the test folder. */
const jpeg = (path: string, color: string) => `
  const parts = ${JSON.stringify(path)}.split("/"); let d = dir
  for (const p of parts.slice(0, -1)) d = await d.getDirectoryHandle(p, { create: true })
  const c = new OffscreenCanvas(600, 400); const x = c.getContext("2d"); x.fillStyle = ${JSON.stringify(color)}; x.fillRect(0, 0, 600, 400)
  const w = await (await d.getFileHandle(parts.at(-1), { create: true })).createWritable()
  await w.write(await c.convertToBlob({ type: "image/jpeg", quality: 0.9 })); await w.close()`

const readText = (page: Page, path: string) =>
  inFolder<string | null>(
    page,
    `try { let d = dir; const p = ${JSON.stringify(path)}.split("/")
       for (const s of p.slice(0, -1)) d = await d.getDirectoryHandle(s)
       return await (await (await d.getFileHandle(p.at(-1))).getFile()).text() } catch { return null }`
  )

const catalogFiles = async (page: Page) => {
  const text = await readText(page, ".creative-suite.json")
  return text
    ? (Object.values(JSON.parse(text).files) as Array<{
        path: string
        rating: number
        flag: string | null
        keywords: string[]
        source?: { path: string; app: string }
      }>)
    : []
}

/** Opens the test folder as a project and waits for its photos. */
async function openFolderProject(page: Page, photos: number) {
  await page.addInitScript(root => {
    window.showDirectoryPicker = async () =>
      (await navigator.storage.getDirectory()).getDirectoryHandle(root, { create: true })
  }, ROOT)
  await page.goto("/")
  await inFolder(page, `for await (const n of dir.keys()) await dir.removeEntry(n, { recursive: true })`)
  for (const [p, color] of [
    ["a.jpg", "#c33"],
    ["b.jpg", "#3c3"],
    ["sub/c.jpg", "#33c"]
  ].slice(0, photos))
    await inFolder(page, jpeg(p, color))
  await page
    .getByRole("button", { name: /open folder/i })
    .first()
    .click()
  await expect(page.getByRole("gridcell")).toHaveCount(photos, { timeout: 60_000 })
}

test("an AI agent marks, edits, undoes and exports in the open tab; destructive actions ask first", async ({
  page
}) => {
  test.setTimeout(300_000)
  let answer: "accept" | "decline" = "accept"
  const asked: string[] = []
  const client = new Client({ name: "e2e", version: "1" }, { capabilities: { elicitation: {} } })
  client.setRequestHandler(ElicitRequestSchema, async req => {
    asked.push(req.params.message)
    return answer === "accept" ? { action: "accept", content: { confirm: true } } : { action: "decline" }
  })
  await client.connect(
    new StdioClientTransport({
      command: "node",
      args: [resolve("mcp/server.ts")],
      env: { ...process.env, RONA_MCP_PORT: PORT, RONA_MCP_ORIGINS: ORIGIN } as Record<string, string>
    })
  )
  const call = async (name: string, args: Record<string, unknown> = {}) => {
    const r = await client.callTool({ name, arguments: args })
    return { error: r.isError === true, body: JSON.parse((r.content as Array<{ text: string }>)[0].text) }
  }
  try {
    // No tab yet.
    expect(await call("list_photos")).toMatchObject({ error: true, body: { code: "NO_TAB" } })

    await openFolderProject(page, 3)

    // Settings > MCP: off by default; port, then the switch.
    await page.getByRole("button", { name: "Settings", exact: true }).first().click()
    const dialog = page.getByRole("dialog", { name: "Settings" })
    await dialog.getByRole("tab", { name: "MCP" }).click()
    await expect(dialog.getByTestId("mcp-status")).toHaveText("Off")
    // The config block scrolls on its own; it never widens the pane (rows and the copy button stay visible).
    const noOverflow = await dialog.getByRole("tabpanel").evaluate(el => el.scrollWidth <= el.clientWidth)
    expect(noOverflow).toBe(true)
    await dialog.getByRole("spinbutton", { name: "Port" }).fill(PORT)
    await page.keyboard.press("Enter")
    await dialog.getByRole("switch", { name: /Allow AI agents/ }).click()
    await expect(dialog.getByTestId("mcp-status")).toHaveText("Connected", { timeout: 20_000 })
    await expect(page.getByText("AI agent connected")).toBeVisible()
    await page.keyboard.press("Escape")

    const status = await call("get_status")
    expect(status.body).toMatchObject({
      tab_connected: true,
      app: "rona-photo",
      project: { name: ROOT, photos: 3 }
    })
    expect((await call("list_photos")).body).toMatchObject({ total: 3 })

    // Marks: on screen at once, and in the shared catalog after the save.
    expect(
      (
        await call("set_marks", {
          photos: ["a.jpg", "sub/c.jpg"],
          rating: 5,
          flag: "pick",
          add_keywords: ["best"]
        })
      ).body
    ).toMatchObject({ changed: 2 })
    await expect(page.getByRole("gridcell", { name: /a\.jpg, 5 stars/ })).toBeVisible()
    expect((await call("list_photos", { min_rating: 5 })).body).toMatchObject({ total: 2 })
    await expect
      .poll(async () => (await catalogFiles(page)).filter(f => f.rating === 5).length, { timeout: 30_000 })
      .toBe(2)
    expect((await catalogFiles(page)).find(f => f.path === "a.jpg")).toMatchObject({
      flag: "pick",
      keywords: ["best"]
    })

    // Presets and adjustments, clamped, one history step each; undo takes the agent's last change back.
    expect((await call("list_presets")).body.presets.length).toBeGreaterThan(3)
    expect((await call("apply_preset", { photos: ["a.jpg"], preset: "Warm Sunset" })).body).toMatchObject({
      applied: 1
    })
    expect((await call("get_photo", { photo: "a.jpg" })).body.adjustments).toMatchObject({ contrast: 12 })
    expect((await call("undo")).body).toMatchObject({ photos: 1 })
    expect((await call("get_photo", { photo: "a.jpg" })).body.adjustments).toEqual({})
    expect((await call("set_adjustments", { photos: ["a.jpg"], settings: { exposure: 99 } })).error).toBe(false)
    expect((await call("get_photo", { photo: "a.jpg" })).body.adjustments).toMatchObject({ exposure: 5 })
    expect((await call("set_adjustments", { photos: ["a.jpg"], settings: { nope: 1 } })).body.code).toBe("INVALID")

    // Export next to the original: a new name, so nothing to confirm; the file and its catalog entry (with source) exist.
    const ex = await call("export_photos", { photos: ["a.jpg"], format: "jpeg", quality: 80, long_edge: 300 })
    expect(ex.body).toMatchObject({ exported: 1, files: ["a-edit.jpg"] })
    expect(asked).toEqual([])
    expect(await readText(page, "a-edit.jpg")).not.toBeNull()
    await expect
      .poll(async () => (await catalogFiles(page)).find(f => f.path === "a-edit.jpg"), { timeout: 30_000 })
      .toMatchObject({ rating: 5, source: { path: "a.jpg", app: "rona-photo" } })

    // Replacing it asks; declined means DENIED and the file is untouched, accepted replaces it.
    answer = "decline"
    expect((await call("export_photos", { photos: ["a.jpg"], format: "jpeg" })).body.code).toBe("DENIED")
    expect(asked).toHaveLength(1)
    answer = "accept"
    expect((await call("export_photos", { photos: ["a.jpg"], format: "jpeg" })).body).toMatchObject({
      exported: 1
    })
    expect(asked).toHaveLength(2)
    // A folder inside the project, and one outside it.
    expect(
      (await call("export_photos", { photos: ["b.jpg"], target: "folder", folder: "exports/web", format: "png" }))
        .body
    ).toMatchObject({ files: ["exports/web/b.png"] })
    expect(
      (await call("export_photos", { photos: ["b.jpg"], target: "folder", folder: "../out" })).body.code
    ).toBe("INVALID")

    // Reset edits: declined leaves the edit, accepted removes it (and the app's own undo is one step).
    answer = "decline"
    expect((await call("reset_edits", { photos: ["a.jpg"] })).body.code).toBe("DENIED")
    expect((await call("get_photo", { photo: "a.jpg" })).body.adjustments).toMatchObject({ exposure: 5 })
    answer = "accept"
    expect((await call("reset_edits", { photos: ["a.jpg"] })).body).toMatchObject({ reset: 1 })
    expect((await call("get_photo", { photo: "a.jpg" })).body.adjustments).toEqual({})

    // The audit log in the project folder.
    const log = (await readText(page, ".rona-mcp-log.jsonl"))!
      .trim()
      .split("\n")
      .map(l => JSON.parse(l))
    expect(log.map(l => l.tool)).toEqual(
      expect.arrayContaining(["set_marks", "apply_preset", "export_photos", "reset_edits"])
    )
    expect(log.filter(l => l.tool === "reset_edits" && l.ok).map(l => l.summary)).toContain("reset 1 photos")
    expect(log.some(l => l.ok === false && l.error.startsWith("INVALID"))).toBe(true)

    // Turning it off disconnects.
    await page.getByRole("button", { name: "Settings", exact: true }).first().click()
    await page.getByRole("dialog", { name: "Settings" }).getByRole("tab", { name: "MCP" }).click()
    await page.getByRole("switch", { name: /Allow AI agents/ }).click()
    await expect(page.getByTestId("mcp-status")).toHaveText("Off")
    await expect(page.getByText("AI agent disconnected")).toBeVisible()
    expect((await call("list_photos")).body.code).toBe("NO_TAB")
  } finally {
    await client.close()
    await portFreed(Number(PORT))
  }
})

/**
 * Waits until nothing listens on the port any more, so the next test's server can bind it (the old one closes its
 * bridge asynchronously after stdin closes).
 * @param port - The bridge port.
 */
async function portFreed(port: number): Promise<void> {
  for (let i = 0; i < 50; i++) {
    const open = await new Promise<boolean>(done => {
      const s = connect(port, "127.0.0.1")
      s.once("connect", () => (s.destroy(), done(true)))
      s.once("error", () => done(false))
    })
    if (!open) return
    await new Promise(r => setTimeout(r, 100))
  }
}

/** Writes `.rona-db.json` the way another app would. */
const editDb = (page: Page, change: string) =>
  inFolder(
    page,
    `const h = await dir.getFileHandle(".rona-db.json"); const db = JSON.parse(await (await h.getFile()).text())
     ${change}
     const w = await h.createWritable(); await w.write(JSON.stringify(db)); await w.close()`
  )
/** A photo's rating as `.rona-db.json` holds it now (undefined while the file is being swapped). */
const dbRating = async (page: Page, name: string) => {
  const text = await readText(page, ".rona-db.json")
  return text ? JSON.parse(text).images.find((i: { fileName: string }) => i.fileName === name)?.rating : undefined
}
/** The window becomes visible again. */
const comeBack = (page: Page) =>
  page.evaluate(() => {
    Object.defineProperty(document, "visibilityState", { configurable: true, get: () => "visible" })
    document.dispatchEvent(new Event("visibilitychange"))
  })

test("the folder database changed outside RONA: reloads in place, or asks when something is unsaved", async ({
  page
}) => {
  test.setTimeout(240_000)
  await openFolderProject(page, 2)
  await page.waitForTimeout(3000) // NOSONAR: no observable end for the saves after the import

  // 1. Nothing unsaved: reloaded quietly, the screen stays (here Develop), info toast.
  await page.getByRole("gridcell").first().dblclick()
  await page.getByRole("slider", { name: "Exposure", exact: true }).waitFor({ timeout: 60_000 })
  const url = page.url()
  await editDb(page, `db.collections.push({ id: "o1", name: "Outside one", imageIds: [], createdAt: "t" })`)
  await comeBack(page)
  await expect(page.getByText("Project updated outside RONA")).toBeVisible({ timeout: 30_000 })
  expect(page.url()).toBe(url)
  await page.getByRole("tab", { name: /library/i }).click()
  const side = page.getByRole("complementary", { name: "Catalog sidebar" })
  await expect(side.getByRole("button", { name: /^Outside one/ })).toBeVisible()

  // 2. Unsaved change here: the banner, and nothing is saved until Reload or Keep mine.
  await page.waitForTimeout(3000) // NOSONAR: no observable end for the saves before the next edit
  await page.getByRole("gridcell", { name: /a\.jpg/ }).click()
  await page.keyboard.press("2") // a rating, saved after a one second debounce
  await editDb(page, `db.collections.push({ id: "o2", name: "Outside two", imageIds: [], createdAt: "t" })`)
  await comeBack(page)
  const banner = page.getByText("Project changed outside RONA")
  await expect(banner).toBeVisible({ timeout: 10_000 })
  await page.waitForTimeout(2500) // NOSONAR: a negative check, nothing may be saved for longer than the autosave debounce
  expect(await dbRating(page, "a.jpg")).toBe(0)
  await page.getByRole("button", { name: "Keep mine" }).click()
  await expect(banner).toHaveCount(0)
  await expect
    .poll(async () => dbRating(page, "a.jpg"), { timeout: 15_000, message: "my version is saved over the other" })
    .toBe(2)
  expect(await inFolder(page, `const k = []; for await (const n of dir.keys()) k.push(n); return k`)).toContain(
    ".rona-db.json"
  )
  expect(
    JSON.parse((await readText(page, ".rona-db.json"))!).collections.map((c: { name: string }) => c.name)
  ).not.toContain("Outside two")

  // 3. Same again, taking the other version with Reload.
  await page.getByRole("gridcell", { name: /a\.jpg/ }).click()
  await page.keyboard.press("4")
  await editDb(page, `db.collections.push({ id: "o3", name: "Outside three", imageIds: [], createdAt: "t" })`)
  await comeBack(page)
  await expect(banner).toBeVisible({ timeout: 10_000 })
  await page.getByRole("button", { name: "Reload" }).click()
  await expect(banner).toHaveCount(0)
  await expect(side.getByRole("button", { name: /^Outside three/ })).toBeVisible()
  // The unsaved rating is gone with Reload: nothing was written over the folder while the banner was up.
  expect(await dbRating(page, "a.jpg")).toBe(2)
})
