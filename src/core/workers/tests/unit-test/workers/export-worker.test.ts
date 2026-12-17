/** The export worker's message protocol, against a fake worker scope; the pipeline behind it is replaced. */
import { beforeEach, describe, expect, it, vi } from "bun:test"
import { mockModule } from "@/test/mock-module"
import { stubGlobal, unstubAllGlobals } from "@/test/globals"
import { resetModules } from "@/test/modules"

const exportPhoto = vi.fn()
const start = vi.fn()

await mockModule("@/core/export/services/export-photo.service", () => ({
  exportPhoto,
  ExportJobError: class extends Error {
    constructor(readonly code: string) {
      super(code)
    }
  }
}))
await mockModule("@/core/export/services/zoom-tiles.service", () => ({ ZoomSession: { start } }))

type Scope = { onmessage: (e: { data: unknown }) => Promise<void>; postMessage: ReturnType<typeof vi.fn> }
let ctx: Scope

const send = (data: unknown) => ctx.onmessage({ data })
/** The zoom steps run on a promise chain: wait until it has drained. */
const settle = () => new Promise(r => setTimeout(r))
const sent = () => ctx.postMessage.mock.calls.map(c => c[0])

function session(over: Record<string, unknown> = {}) {
  return {
    width: 400,
    height: 300,
    render: vi.fn(async () => undefined),
    dispose: vi.fn(async () => undefined),
    ...over
  }
}

beforeEach(async () => {
  resetModules()
  unstubAllGlobals()
  exportPhoto.mockReset()
  start.mockReset()
  ctx = { onmessage: async () => undefined, postMessage: vi.fn() }
  stubGlobal("self", ctx)
  await import("../../../export.worker")
})

describe("probe", () => {
  const canRender = async () => {
    await send({ type: "probe", id: 1 })
    return sent().at(-1)
  }
  /** An OffscreenCanvas where only the listed context types exist. */
  const canvasWith = (...types: string[]) =>
    class {
      getContext(t: string) {
        return types.includes(t) ? {} : null
      }
    }

  it("says no without OffscreenCanvas", async () => {
    stubGlobal("OffscreenCanvas", undefined)
    expect(await canRender()).toEqual({ type: "probe", id: 1, canRender: false })
  })

  it("says yes with WebGPU, without creating a canvas", async () => {
    stubGlobal("OffscreenCanvas", canvasWith())
    stubGlobal("navigator", { gpu: {} })
    expect(await canRender()).toMatchObject({ canRender: true })
  })

  it.each([
    [["webgl2"], true],
    [["2d"], true],
    [[], false]
  ])("without WebGPU, contexts %j give %s", async (types, expected) => {
    stubGlobal("OffscreenCanvas", canvasWith(...types))
    stubGlobal("navigator", {})
    expect(await canRender()).toMatchObject({ canRender: expected })
  })

  it("says no when creating a context throws", async () => {
    stubGlobal(
      "OffscreenCanvas",
      class {
        getContext() {
          throw new Error("blocked")
        }
      }
    )
    stubGlobal("navigator", {})
    expect(await canRender()).toMatchObject({ canRender: false })
  })
})

describe("photo", () => {
  const job = { imageId: "a" }

  it("relays progress and phases, then posts the result", async () => {
    exportPhoto.mockImplementation(async (_job, hooks) => {
      hooks.onProgress({ band: 1, bands: 2 })
      hooks.onPhase({ phase: "decode" })
      return { width: 10 }
    })
    await send({ type: "photo", id: 7, job })
    expect(exportPhoto).toHaveBeenCalledWith(job, expect.anything())
    expect(sent()).toEqual([
      { type: "progress", id: 7, band: 1, bands: 2 },
      { type: "phase", id: 7, event: { phase: "decode" } },
      { type: "result", id: 7, result: { width: 10 } }
    ])
  })

  it("posts the pipeline's reason code, and 'render' for anything else", async () => {
    const { ExportJobError } = await import("../../../../export/services/export-photo.service")
    exportPhoto.mockRejectedValueOnce(new ExportJobError("memory")).mockRejectedValueOnce(new TypeError("x"))
    await send({ type: "photo", id: 1, job })
    await send({ type: "photo", id: 2, job })
    expect(sent()).toEqual([
      { type: "result", id: 1, error: "memory" },
      { type: "result", id: 2, error: "render" }
    ])
  })

  it("cancel aborts the running photo only", async () => {
    let signal!: AbortSignal
    let finish!: () => void
    exportPhoto.mockImplementation(
      (_job, hooks) =>
        new Promise<void>(res => {
          signal = hooks.signal
          finish = res
        })
    )
    const running = send({ type: "photo", id: 3, job })
    await send({ type: "cancel", id: 99 })
    expect(signal.aborted).toBe(false)
    await send({ type: "cancel", id: 3 })
    expect(signal.aborted).toBe(true)
    finish()
    await running
  })
})

describe("zoom", () => {
  const open = async (id: number, result: unknown) => {
    start.mockResolvedValueOnce(result)
    await send({ type: "zoom-open", id, job: { imageId: "a" } })
    await settle()
  }

  it("opens a session and reports its size", async () => {
    await open(1, { session: session() })
    expect(start).toHaveBeenCalledWith({ imageId: "a" })
    expect(sent()).toEqual([{ type: "zoom-opened", id: 1, ok: true, width: 400, height: 300 }])
  })

  it("passes on why there is no session, and 'unavailable' when starting throws", async () => {
    await open(1, { ok: false, reason: "storage" })
    start.mockRejectedValueOnce(new Error("boom"))
    await send({ type: "zoom-open", id: 2, job: {} })
    await settle()
    expect(sent()).toEqual([
      { type: "zoom-opened", id: 1, ok: false, reason: "storage" },
      { type: "zoom-opened", id: 2, ok: false, reason: "unavailable" }
    ])
  })

  it("disposes the old session before opening the next, even when disposing fails", async () => {
    const old = session({ dispose: vi.fn(async () => Promise.reject(new Error("x"))) })
    await open(1, { session: old })
    await open(2, { session: session() })
    expect(old.dispose).toHaveBeenCalledTimes(1)
    expect(sent().at(-1)).toMatchObject({ id: 2, ok: true })
  })

  it("transfers each tile and then reports done", async () => {
    const bitmap = {}
    const s = session({
      render: vi.fn(async (_req, onTile) => onTile({ x: 0, y: 0, width: 2, height: 2 }, bitmap))
    })
    await open(1, { session: s })
    await send({ type: "zoom-tiles", id: 5, request: { tiles: [] } })
    await settle()
    expect(ctx.postMessage.mock.calls.slice(1)).toEqual([
      [{ type: "zoom-tile", id: 5, rect: { x: 0, y: 0, width: 2, height: 2 }, bitmap }, [bitmap]],
      [{ type: "zoom-done", id: 5, ok: true }]
    ])
  })

  it("reports a failed render, and stops one that is cancelled", async () => {
    let signal!: AbortSignal
    const s = session({
      render: vi.fn(async (_req, _onTile, stop: AbortSignal) => {
        signal = stop
        throw new Error("lost")
      })
    })
    await open(1, { session: s })
    await send({ type: "zoom-tiles", id: 6, request: {} })
    await send({ type: "cancel", id: 6 })
    await settle()
    expect(signal.aborted).toBe(true)
    expect(sent().at(-1)).toEqual({ type: "zoom-done", id: 6, ok: false })
  })

  it("answers a tile request with done when no photo is open", async () => {
    await send({ type: "zoom-tiles", id: 8, request: {} })
    await settle()
    expect(sent()).toEqual([{ type: "zoom-done", id: 8, ok: true }])
  })

  it("close disposes the session and confirms; a later request renders nothing", async () => {
    const s = session({ dispose: vi.fn(async () => Promise.reject(new Error("x"))) })
    await open(1, { session: s })
    await send({ type: "zoom-close", id: 2 })
    await send({ type: "zoom-tiles", id: 3, request: {} })
    await settle()
    expect(s.dispose).toHaveBeenCalledTimes(1)
    expect(s.render).not.toHaveBeenCalled()
    expect(sent().slice(1)).toEqual([
      { type: "zoom-closed", id: 2 },
      { type: "zoom-done", id: 3, ok: true }
    ])
  })
})
