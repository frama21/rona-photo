/** The tab's side of the bridge: nothing connects while it is off, the hello says which project is open, calls run one at a time. */
import { afterEach, beforeEach, describe, expect, it, vi } from "bun:test"
import { advanceTimers } from "@/test/wait"
import { mockModule } from "@/test/mock-module"
import { stubGlobal, unstubAllGlobals } from "@/test/globals"
import { resetStore } from "../../../../test/store-test-utils"
import { useAppStore } from "@/app/stores"

const toast = vi.fn()
await mockModule("@/shared/components/ui", () => ({ toast: (...a: unknown[]) => toast(...a) }))
const tool = vi.fn()
await mockModule("@/app/services/mcp-bridge/mcp-tools.service", () => ({ toolFor: () => tool }))
await mockModule("@/app/services/mcp-bridge/mcp-audit.service", () => ({
  auditLog: vi.fn(async () => undefined)
}))

/** A WebSocket the test drives by hand. */
class FakeSocket {
  static all: FakeSocket[] = []
  static OPEN = 1
  readyState = 0
  sent: Array<Record<string, unknown>> = []
  onopen: (() => void) | null = null
  onmessage: ((e: { data: string }) => void) | null = null
  onclose: ((e: { code: number }) => void) | null = null
  onerror: (() => void) | null = null
  closed = false
  constructor(public url: string) {
    FakeSocket.all.push(this)
  }
  send(text: string) {
    this.sent.push(JSON.parse(text))
  }
  close() {
    this.closed = true
  }
  open() {
    this.readyState = 1
    this.onopen?.()
  }
  receive(m: unknown) {
    this.onmessage?.({ data: typeof m === "string" ? m : JSON.stringify(m) })
  }
  drop(code = 1006) {
    this.readyState = 3
    this.onclose?.({ code })
  }
}

const last = () => FakeSocket.all.at(-1)!
import * as mod from "../../../services/mcp-bridge/mcp-bridge.service"
const status = () => useAppStore.getState().mcp.status

beforeEach(() => {
  vi.useFakeTimers()
  FakeSocket.all = []
  toast.mockReset()
  tool.mockReset()
  stubGlobal("WebSocket", FakeSocket)
  resetStore(["a"])
})
afterEach(() => {
  mod.syncBridge(false, 41173)
  unstubAllGlobals()
  vi.useRealTimers()
})

describe("bridge client", () => {
  it("connects to 127.0.0.1 on the chosen port and says which project is open", () => {
    mod.syncBridge(true, 41999)
    expect(last().url).toBe("ws://127.0.0.1:41999")
    expect(status()).toBe("waiting")
    last().open()
    expect(last().sent[0]).toMatchObject({
      type: "hello",
      protocol: 1,
      app: "rona-photo",
      project: { id: "p1", name: "Test" }
    })
    // closing the project says so
    useAppStore.getState().catalog.closeProject()
    expect(last().sent.at(-1)).toMatchObject({ type: "hello", project: null })
  })

  it("is connected (with one toast) only once the connection stays", async () => {
    mod.syncBridge(true, 41173)
    last().open()
    expect(status()).toBe("waiting")
    await advanceTimers(500)
    expect(status()).toBe("connected")
    expect(toast).toHaveBeenCalledTimes(1)
    expect(toast.mock.calls[0][0]).toMatchObject({ type: "info", title: "AI agent connected" })
    last().drop()
    expect(status()).toBe("waiting")
    expect(toast.mock.calls[1][0]).toMatchObject({ title: "AI agent disconnected" })
  })

  it("a second tab (4001) shows another-tab, no toast, and keeps trying", async () => {
    mod.syncBridge(true, 41173)
    last().open()
    last().drop(4001)
    await advanceTimers(500)
    expect(status()).toBe("another-tab")
    expect(toast).not.toHaveBeenCalled()
    const n = FakeSocket.all.length
    await advanceTimers(1500)
    expect(FakeSocket.all).toHaveLength(n + 1)
  })

  it("retries quietly while the server is not running (no toast per attempt)", async () => {
    mod.syncBridge(true, 41173)
    last().drop()
    await advanceTimers(1100)
    last().drop()
    await advanceTimers(2100)
    expect(FakeSocket.all).toHaveLength(3)
    expect(toast).not.toHaveBeenCalled()
    expect(status()).toBe("waiting")
  })

  it("drops an oversized or binary frame and answers BUSY when too many calls wait", async () => {
    mod.syncBridge(true, 41173)
    last().open()
    let release!: () => void
    tool.mockImplementation(() => new Promise(r => (release = () => r({ data: {}, summary: "" }))))
    last().receive("x".repeat(8 * 1024 * 1024 + 1))
    last().onmessage?.({ data: new ArrayBuffer(4) as never })
    expect(tool).not.toHaveBeenCalled()
    for (let i = 0; i < 22; i++) last().receive({ type: "call", id: `c${i}`, method: "list_photos", params: {} })
    await advanceTimers(0)
    // c0 runs, c1..c20 wait, c21 is refused
    expect(last().sent.at(-1)).toMatchObject({ id: "c21", ok: false, error: { code: "BUSY" } })
    tool.mockReset()
    release()
  })

  it("runs a call and sends its result with the summary; a failure carries its code", async () => {
    mod.syncBridge(true, 41173)
    last().open()
    tool.mockResolvedValueOnce({ data: { n: 1 }, summary: "one" })
    last().receive({ type: "call", id: "c1", method: "list_photos", params: {} })
    await advanceTimers(0)
    expect(last().sent.at(-1)).toEqual({ type: "result", id: "c1", ok: true, data: { n: 1, summary: "one" } })
    const { McpToolError } = await import("../../../services/mcp-bridge/mcp-tool-error.service")
    tool.mockRejectedValueOnce(new McpToolError("BUSY", "later"))
    last().receive({ type: "call", id: "c2", method: "list_photos", params: {} })
    await advanceTimers(0)
    expect(last().sent.at(-1)).toEqual({
      type: "result",
      id: "c2",
      ok: false,
      error: { code: "BUSY", message: "later" }
    })
    tool.mockRejectedValueOnce(new Error("odd"))
    last().receive({ type: "call", id: "c3", method: "list_photos", params: {} })
    await advanceTimers(0)
    expect(last().sent.at(-1)).toMatchObject({ ok: false, error: { code: "FAILED", message: "odd" } })
  })

  it("runs calls one after another", async () => {
    mod.syncBridge(true, 41173)
    last().open()
    const order: string[] = []
    let release!: () => void
    tool.mockImplementationOnce(async () => {
      order.push("first start")
      await new Promise<void>(r => (release = r))
      order.push("first end")
      return { data: {}, summary: "" }
    })
    tool.mockImplementationOnce(async () => {
      order.push("second")
      return { data: {}, summary: "" }
    })
    last().receive({ type: "call", id: "1", method: "x", params: {} })
    last().receive({ type: "call", id: "2", method: "x", params: {} })
    await advanceTimers(0)
    expect(order).toEqual(["first start"])
    release()
    await advanceTimers(0)
    expect(order).toEqual(["first start", "first end", "second"])
  })

  it("drops anything that is not a valid call", async () => {
    mod.syncBridge(true, 41173)
    last().open()
    for (const m of [
      "not json",
      { type: "call" },
      { type: "call", id: "1", method: "Bad-Name", params: {} },
      { type: "call", id: "1", method: "x", params: [] },
      { type: "result" }
    ])
      last().receive(m)
    await advanceTimers(0)
    expect(tool).not.toHaveBeenCalled()
    expect(last().sent).toHaveLength(1) // only the hello
  })

  it("off closes the connection and stops retrying; a new port reconnects", async () => {
    mod.syncBridge(true, 41173)
    const first = last()
    first.open()
    await advanceTimers(500)
    mod.syncBridge(true, 41200)
    expect(first.closed).toBe(true)
    expect(last().url).toBe("ws://127.0.0.1:41200")
    mod.syncBridge(false, 41200)
    expect(status()).toBe("off")
    const n = FakeSocket.all.length
    await advanceTimers(60_000)
    expect(FakeSocket.all).toHaveLength(n)
  })
})

describe("zero egress while off", () => {
  it("startMcpBridge loads nothing and opens no socket until it is turned on", async () => {
    const { startMcpBridge } = await import("../../../services/mcp-start.service")
    startMcpBridge()
    await advanceTimers(10)
    expect(FakeSocket.all).toHaveLength(0)
    useAppStore.getState().mcp.setEnabled(true)
    await advanceTimers(10)
    expect(FakeSocket.all).toHaveLength(1)
    useAppStore.getState().mcp.setEnabled(false)
    await advanceTimers(10)
    expect(useAppStore.getState().mcp.status).toBe("off")
  })
})
