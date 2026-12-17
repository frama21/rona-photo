/** The main-thread client of the zoom worker: opening a session, tile by tile answers, crashes and closing. */
import { afterEach, describe, expect, it, vi } from "bun:test"
import { stubGlobal, unstubAllGlobals } from "@/test/globals"
import type { ZoomOpenJob, ZoomTileRequest } from "@/core/export"
import type { TileRect } from "@/core/render"
import { closeZoomSession, openZoomSession, requestZoomTiles } from "../../../services/zoom-tiles-client.service"

type Msg = { type: string; id: number }

/** A stand-in worker that records what it is sent and lets the test answer by hand. */
class FakeWorker {
  static last: FakeWorker | null = null
  static instances = 0
  onmessage: ((e: MessageEvent) => void) | null = null
  onerror: (() => void) | null = null
  sent: Msg[] = []
  terminated = false
  constructor() {
    FakeWorker.last = this
    FakeWorker.instances++
  }
  postMessage(msg: Msg) {
    this.sent.push(msg)
  }
  terminate() {
    this.terminated = true
  }
  /** Delivers a message from the worker to the client. */
  answer(data: unknown) {
    this.onmessage?.({ data } as MessageEvent)
  }
}

const job = {} as ZoomOpenJob
const request = {} as ZoomTileRequest
const rect = { x: 0, y: 0, w: 10, h: 10 } as unknown as TileRect
const bitmap = () => ({ close: vi.fn() }) as unknown as ImageBitmap & { close: ReturnType<typeof vi.fn> }

afterEach(async () => {
  // Ends any session a test left open, then restores the globals.
  const w = FakeWorker.last
  const closing = closeZoomSession()
  if (w && !w.terminated) {
    const close = w.sent.find(m => m.type === "zoom-close")
    if (close) w.answer({ type: "zoom-closed", id: close.id })
  }
  await closing
  FakeWorker.last = null
  FakeWorker.instances = 0
  unstubAllGlobals()
})

describe("zoom tiles client", () => {
  it("opens a session in a new worker and resolves with the worker's answer", async () => {
    stubGlobal("Worker", FakeWorker)
    const opened = openZoomSession(job, [])
    const w = FakeWorker.last!
    expect(w.sent[0]).toMatchObject({ type: "zoom-open", job })
    w.answer({ type: "zoom-opened", id: w.sent[0].id, ok: true, width: 4000, height: 3000 })
    expect(await opened).toMatchObject({ ok: true, width: 4000 })
    // A second open reuses the same worker
    void openZoomSession(job, [])
    expect(FakeWorker.instances).toBe(1)
  })

  it("answers a request with nothing to wait for when there is no session", async () => {
    const run = requestZoomTiles(request, [], vi.fn())
    await run.done
    expect(run.cancel()).toBeUndefined()
  })

  it("hands each tile to onTile and finishes the request on the final message", async () => {
    stubGlobal("Worker", FakeWorker)
    void openZoomSession(job, [])
    const w = FakeWorker.last!
    const onTile = vi.fn()
    const tile = bitmap()
    const run = requestZoomTiles(request, [], onTile)
    const id = w.sent[1].id
    expect(w.sent[1]).toMatchObject({ type: "zoom-tiles", request })
    w.answer({ type: "zoom-tile", id, rect, bitmap: tile })
    expect(onTile).toHaveBeenCalledWith(rect, tile)
    let finished = false
    void run.done.then(() => (finished = true))
    await Promise.resolve()
    expect(finished).toBe(false)
    w.answer({ type: "zoom-done", id })
    await run.done
    expect(finished).toBe(true)
    // The request is gone: a late tile for it is closed instead of drawn
    const late = bitmap()
    w.answer({ type: "zoom-tile", id, rect, bitmap: late })
    expect(late.close).toHaveBeenCalledTimes(1)
    expect(onTile).toHaveBeenCalledTimes(1)
  })

  it("cancels a request by its id", () => {
    stubGlobal("Worker", FakeWorker)
    void openZoomSession(job, [])
    const w = FakeWorker.last!
    const run = requestZoomTiles(request, [], vi.fn())
    run.cancel()
    expect(w.sent[2]).toEqual({ type: "cancel", id: w.sent[1].id })
  })

  it("ignores an unknown answer that is not a tile", () => {
    stubGlobal("Worker", FakeWorker)
    void openZoomSession(job, [])
    expect(() => FakeWorker.last!.answer({ type: "zoom-done", id: 9999 })).not.toThrow()
  })

  it("tells everything waiting that the decode failed when the worker crashes, and starts a new one next time", async () => {
    stubGlobal("Worker", FakeWorker)
    const opened = openZoomSession(job, [])
    const w = FakeWorker.last!
    const run = requestZoomTiles(request, [], vi.fn())
    w.onerror?.()
    expect(await opened).toEqual({ ok: false, reason: "decode" })
    await run.done
    expect(w.terminated).toBe(true)
    void openZoomSession(job, [])
    expect(FakeWorker.instances).toBe(2)
    expect(FakeWorker.last).not.toBe(w)
  })

  it("closes the session: asks the worker to close, then stops it", async () => {
    stubGlobal("Worker", FakeWorker)
    void openZoomSession(job, [])
    const w = FakeWorker.last!
    const closing = closeZoomSession()
    const close = w.sent.find(m => m.type === "zoom-close")!
    expect(w.terminated).toBe(false)
    w.answer({ type: "zoom-closed", id: close.id })
    await closing
    expect(w.terminated).toBe(true)
    // Nothing left to close
    await closeZoomSession()
  })

  it("stops a worker that does not answer the close within three seconds", async () => {
    stubGlobal("Worker", FakeWorker)
    vi.useFakeTimers()
    try {
      void openZoomSession(job, [])
      const w = FakeWorker.last!
      const closing = closeZoomSession()
      vi.advanceTimersByTime(3000)
      await closing
      expect(w.terminated).toBe(true)
    } finally {
      vi.useRealTimers()
    }
  })
})
