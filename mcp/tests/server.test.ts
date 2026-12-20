// The MCP server in-process: an SDK client over a linked in-memory transport, a stand-in tab over a real WebSocket.
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { Client } from "@modelcontextprotocol/sdk/client/index.js"
import { InMemoryTransport } from "@modelcontextprotocol/sdk/inMemory.js"
import { ElicitRequestSchema } from "@modelcontextprotocol/sdk/types.js"
import "@/test/node-env"
import { afterEach, beforeEach, describe, expect, it } from "bun:test"
import WebSocket from "ws"
import { createRonaServer } from "../app"
import type { Bridge } from "../bridge"

const ORIGIN = "http://localhost:5173"
type Call = { id: string; method: string; params: Record<string, unknown> }

let bridge: Bridge
let client: Client
let tab: WebSocket | null = null
const calls: Call[] = []
/** What the stand-in tab answers, by method. */
let answers: Record<string, (params: Record<string, unknown>) => unknown> = {}
let asked: string[] = []
let dir: string

/** Starts the server and connects a client; `elicit` is how the client answers confirmations (null = unsupported). */
async function start(elicit: "accept" | "decline" | null, timeoutMs = 5000) {
  const made = createRonaServer({ port: 0, extraOrigins: [], timeoutMs })
  bridge = made.bridge
  await bridge.ready
  client = new Client({ name: "test", version: "1" }, elicit ? { capabilities: { elicitation: {} } } : {})
  if (elicit)
    client.setRequestHandler(ElicitRequestSchema, async req => {
      asked.push(req.params.message)
      return elicit === "accept" ? { action: "accept", content: { confirm: true } } : { action: "decline" }
    })
  const [a, b] = InMemoryTransport.createLinkedPair()
  await Promise.all([made.mcp.connect(a), client.connect(b)])
}

/** Connects a stand-in tab that answers calls from `answers`. */
async function connectTab(
  project: { id: string; name: string } | null = { id: "p1", name: "Shoot" },
  origin = ORIGIN
) {
  const ws = new WebSocket(`ws://127.0.0.1:${bridge.port()}`, { headers: { Origin: origin } })
  await new Promise<void>((resolve, reject) => {
    ws.once("open", () => resolve())
    ws.once("error", reject)
  })
  ws.send(JSON.stringify({ type: "hello", protocol: 1, app: "rona-photo", version: "2.10.0", project }))
  ws.on("message", raw => {
    const call = JSON.parse(String(raw)) as Call
    calls.push(call)
    const fn = answers[call.method]
    if (!fn)
      return ws.send(
        JSON.stringify({ type: "result", id: call.id, ok: false, error: { code: "INVALID", message: "no" } })
      )
    ws.send(JSON.stringify({ type: "result", id: call.id, ok: true, data: fn(call.params) }))
  })
  tab = ws
  await new Promise(r => setTimeout(r, 50))
  return ws
}

const call = async (name: string, args: Record<string, unknown> = {}) => {
  const r = await client.callTool({ name, arguments: args })
  const text = (r.content as Array<{ text: string }>)[0].text
  return { isError: r.isError === true, body: JSON.parse(text) as Record<string, unknown> }
}

beforeEach(async () => {
  calls.length = 0
  asked = []
  answers = {}
  dir = await mkdtemp(join(tmpdir(), "rona-mcp-srv-"))
})
afterEach(async () => {
  tab?.terminate()
  tab = null
  await client?.close()
  await bridge?.close()
  await rm(dir, { recursive: true, force: true })
})

describe("without a tab", () => {
  it("answers NO_TAB with the instruction", async () => {
    await start(null)
    const r = await call("list_photos")
    expect(r.isError).toBe(true)
    expect(r.body).toMatchObject({ code: "NO_TAB" })
    expect(String(r.body.message)).toContain("Settings > MCP")
    expect((await call("export_photos", { photos: ["a"] })).body.code).toBe("NO_TAB")
    expect((await call("apply_preset", { photos: ["a"], preset: "x" })).body.code).toBe("NO_TAB")
  })

  it("get_status says no tab", async () => {
    await start(null)
    expect((await call("get_status")).body).toMatchObject({ tab_connected: false })
  })

  it("reads and marks a project folder given as project_path, and logs it", async () => {
    await writeFile(join(dir, "one.jpg"), Buffer.alloc(500, 1))
    await writeFile(
      join(dir, ".rona-db.json"),
      JSON.stringify({
        id: "p",
        name: "S",
        images: [{ id: "a", fileName: "one.jpg", relativePath: "one.jpg", exif: {}, dimensions: {} }]
      })
    )
    await start(null)
    const list = await call("list_photos", { project_path: dir })
    expect(list.body).toMatchObject({ total: 1 })
    const set = await call("set_marks", { project_path: dir, photos: ["a"], rating: 4 })
    expect(set.body).toMatchObject({ changed: 1 })
    expect((await call("list_photos", { project_path: dir, min_rating: 4 })).body).toMatchObject({ total: 1 })
    expect(
      (await call("set_marks", { project_path: dir, photos: ["a"], rating: 4, dry_run: true })).body
    ).toMatchObject({ dry_run: true })
    expect((await call("set_marks", { project_path: dir, photos: ["nope"], rating: 4 })).body.code).toBe(
      "NOT_FOUND"
    )
    // A custom colour is accepted as lowercase #rrggbb only.
    expect((await call("set_marks", { project_path: dir, photos: ["a"], label: "#14b8a6" })).body).toMatchObject({
      changed: 1
    })
    expect((await call("list_photos", { project_path: dir, label: "#14b8a6" })).body).toMatchObject({ total: 1 })
    // The input schema refuses the rest before the tool runs (a protocol error, not the tool's JSON).
    for (const label of ["#14B8A6", "#abc", "teal"]) {
      const r = await client.callTool({
        name: "set_marks",
        arguments: { project_path: dir, photos: ["a"], label }
      })
      expect(r.isError).toBe(true)
    }
    const log = (await readFile(join(dir, ".rona-mcp-log.jsonl"), "utf8"))
      .trim()
      .split("\n")
      .map(l => JSON.parse(l))
    expect(log.map(l => l.tool)).toContain("set_marks")
    // Edits and exports never run on disk.
    expect((await call("export_photos", { photos: ["a"], project_path: dir })).body.code).toBe("NO_TAB")
  })
})

describe("bridge security", () => {
  it("refuses a page from another origin and a client with no origin", async () => {
    await start(null)
    await expect(connectTab(null, "https://evil.example")).rejects.toThrow()
    const ws = new WebSocket(`ws://127.0.0.1:${bridge.port()}`)
    await expect(new Promise((_, reject) => ws.once("error", reject))).rejects.toThrow()
    expect(bridge.hello()).toBeNull()
  })

  it("closes a second tab with 4001 and keeps the first", async () => {
    await start(null)
    await connectTab()
    const second = new WebSocket(`ws://127.0.0.1:${bridge.port()}`, { headers: { Origin: ORIGIN } })
    const closed = await new Promise<{ code: number; reason: string }>(resolve =>
      second.once("close", (code, reason) => resolve({ code, reason: String(reason) }))
    )
    expect(closed).toEqual({ code: 4001, reason: "Another RONA tab is connected" })
    expect(bridge.hello()?.project?.name).toBe("Shoot")
  })

  it("ignores a hello with another protocol version", async () => {
    await start(null)
    const ws = await connectTab()
    ws.send(JSON.stringify({ type: "hello", protocol: 99, app: "rona-photo", version: "x", project: null }))
    await new Promise(r => setTimeout(r, 100))
    expect(bridge.hello()).toBeNull()
  })
})

describe("with a tab", () => {
  it("sends reads to the tab", async () => {
    await start(null)
    answers = {
      list_photos: () => ({ total: 1, offset: 0, photos: [{ id: "a" }] }),
      get_status: () => ({ app: "rona-photo" })
    }
    await connectTab()
    expect((await call("list_photos", { min_rating: 3 })).body.total).toBe(1)
    expect(calls[0]).toMatchObject({ method: "list_photos", params: { min_rating: 3 } })
    expect((await call("get_status")).body).toMatchObject({ tab_connected: true, app: "rona-photo" })
  })

  it("answers NO_PROJECT when the tab has none", async () => {
    await start(null)
    await connectTab(null)
    expect((await call("list_photos")).body.code).toBe("NO_PROJECT")
  })

  it("passes the tab's error code on", async () => {
    await start(null)
    await connectTab()
    expect((await call("list_presets")).body).toMatchObject({ code: "INVALID" })
  })

  it("fails a waiting call when the tab goes away, and when it never answers", async () => {
    await start(null, 300)
    const ws = await connectTab()
    answers = {}
    ws.removeAllListeners("message")
    const pending = call("list_presets")
    await new Promise(r => setTimeout(r, 50))
    ws.terminate()
    expect((await pending).body.code).toBe("NO_TAB")
    await connectTab()
    tab!.removeAllListeners("message")
    expect((await call("list_presets")).body).toMatchObject({ code: "FAILED" })
  })

  it("progress keeps a long call alive", async () => {
    await start(null, 300)
    const ws = await connectTab()
    ws.removeAllListeners("message")
    ws.on("message", async raw => {
      const c = JSON.parse(String(raw)) as Call
      for (let i = 1; i <= 4; i++) {
        await new Promise(r => setTimeout(r, 150))
        ws.send(JSON.stringify({ type: "progress", id: c.id, progress: i / 5 }))
      }
      ws.send(JSON.stringify({ type: "result", id: c.id, ok: true, data: { presets: [] } }))
    })
    expect((await call("list_presets")).isError).toBe(false) // 750 ms in total, timeout 300 ms
  })
})

describe("confirmation", () => {
  it("reset_edits: asks, then resets", async () => {
    await start("accept")
    answers = { reset_edits: p => (p.dry_run ? { dry_run: true, photos: 3, with_edits: 2 } : { reset: 3 }) }
    await connectTab()
    const r = await call("reset_edits", { photos: ["a", "b", "c"] })
    expect(r.body).toMatchObject({ reset: 3 })
    expect(asked).toEqual(["Reset all edits on 2 photos? (Undo can bring them back.)"])
    expect(calls.map(c => c.params.dry_run)).toEqual([true, false])
  })

  it("reset_edits: declined or unsupported means DENIED and nothing changes", async () => {
    answers = { reset_edits: p => (p.dry_run ? { with_edits: 2 } : { reset: 3 }) }
    await start("decline")
    await connectTab()
    expect((await call("reset_edits", { photos: ["a"] })).body.code).toBe("DENIED")
    expect(calls.every(c => c.params.dry_run === true)).toBe(true)
    tab?.terminate()
    await client.close()
    await bridge.close()
    calls.length = 0
    await start(null)
    await connectTab()
    expect((await call("reset_edits", { photos: ["a"] })).body.code).toBe("DENIED")
    expect(calls.every(c => c.params.dry_run === true)).toBe(true)
  })

  it("reset_edits: nothing to reset needs no question; dry_run never asks", async () => {
    await start("decline")
    answers = { reset_edits: () => ({ photos: 1, with_edits: 0 }) }
    await connectTab()
    expect((await call("reset_edits", { photos: ["a"] })).body).toMatchObject({ reset: 0 })
    expect((await call("reset_edits", { photos: ["a"], dry_run: true })).isError).toBe(false)
    expect(asked).toEqual([])
  })

  it("export_photos: replacing a file asks, a new name does not", async () => {
    await start("accept")
    let overwrites: string[] = ["a-edit.jpg"]
    answers = {
      export_photos: p => (p.dry_run ? { overwrites } : { exported: 1, failed: [], files: ["a-edit.jpg"] })
    }
    await connectTab()
    expect((await call("export_photos", { photos: ["a"] })).body).toMatchObject({ exported: 1 })
    expect(asked).toHaveLength(1)
    expect(calls.at(-1)?.params).toMatchObject({ allow_overwrite: true })
    overwrites = []
    asked = []
    await call("export_photos", { photos: ["a"] })
    expect(asked).toEqual([])
    expect(calls.at(-1)?.params).toMatchObject({ allow_overwrite: false })
  })

  it("export_photos: declined means DENIED and nothing is exported", async () => {
    await start("decline")
    answers = { export_photos: p => (p.dry_run ? { overwrites: ["a-edit.jpg"] } : { exported: 1 }) }
    await connectTab()
    expect((await call("export_photos", { photos: ["a"] })).body.code).toBe("DENIED")
    expect(calls.every(c => c.params.dry_run === true)).toBe(true)
  })

  it("a client cannot pass allow_overwrite itself", async () => {
    await start("decline")
    answers = { export_photos: p => (p.dry_run ? { overwrites: ["a-edit.jpg"] } : { exported: 1 }) }
    await connectTab()
    expect((await call("export_photos", { photos: ["a"], allow_overwrite: true })).body.code).toBe("DENIED")
  })
})

describe("listing", () => {
  it("offers the tools, the resource and the prompt", async () => {
    await start(null)
    const tools = (await client.listTools()).tools.map(t => t.name)
    expect(tools).toEqual(
      expect.arrayContaining([
        "get_status",
        "list_photos",
        "get_photo",
        "set_marks",
        "list_presets",
        "apply_preset",
        "set_adjustments",
        "reset_edits",
        "undo",
        "export_photos"
      ])
    )
    expect((await client.listResources()).resources.map(r => r.uri)).toEqual(["rona://project"])
    expect((await client.listPrompts()).prompts.map(p => p.title)).toEqual(["Cull and export picks"])
    const res = await client.readResource({ uri: "rona://project" })
    expect(JSON.parse(String((res.contents[0] as { text: string }).text))).toMatchObject({ tab_connected: false })
  })
})
