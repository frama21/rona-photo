import { describe, it, expect, vi, beforeEach, afterEach } from "bun:test"
import { mockModule } from "@/test/mock-module"
import { stubGlobal, unstubAllGlobals } from "@/test/globals"

const dispose = vi.fn()
const createRenderer = vi.fn(async () => ({ dispose, backend: "webgl2" }) as never)
await mockModule("@/core/render/services/renderer.service", () => ({
  createRenderer: (...a: unknown[]) => createRenderer(...(a as []))
}))

import { RENDERER_RETRY_MS } from "../../../constants/renderer-lease.constants"

class FakeCanvas {
  constructor(
    public width: number,
    public height: number
  ) {}
}

beforeEach(() => {
  createRenderer.mockClear()
  dispose.mockClear()
  stubGlobal("OffscreenCanvas", FakeCanvas)
})
afterEach(() => unstubAllGlobals())

const make = async (over = {}) => {
  const { createRendererLease } = await import("../../../services/renderer-lease.service")
  return createRendererLease({ width: 100, height: 50, preference: () => "auto", ...over })
}

describe("createRendererLease", () => {
  it("creates the renderer once, even for concurrent acquires, with the preference read at creation", async () => {
    let pref: "auto" | "webgl2" = "webgl2"
    const lease = await make({ preference: () => pref })
    const [a, b] = await Promise.all([lease.acquire(), lease.acquire()])
    pref = "auto"
    expect(a).toBe(b)
    expect(createRenderer).toHaveBeenCalledTimes(1)
    expect(createRenderer).toHaveBeenCalledWith(lease.canvas, "webgl2")
    expect(lease.peek()).toBe(a)
  })

  it("sizes the canvas from options and resizes per call only when asked", async () => {
    const fixed = await make()
    await fixed.acquire(999, 999)
    expect([fixed.canvas!.width, fixed.canvas!.height]).toEqual([999, 999]) // first call decides the initial size
    await fixed.acquire(10, 10)
    expect([fixed.canvas!.width, fixed.canvas!.height]).toEqual([999, 999])

    const resizing = await make({ resizeOnAcquire: true })
    await resizing.acquire(300, 200)
    await resizing.acquire(640, 480)
    expect([resizing.canvas!.width, resizing.canvas!.height]).toEqual([640, 480])
  })

  it("returns null without OffscreenCanvas", async () => {
    stubGlobal("OffscreenCanvas", undefined)
    const lease = await make()
    expect(await lease.acquire()).toBeNull()
    expect(createRenderer).not.toHaveBeenCalled()
  })

  it("does not cache a failed creation forever: null or rejected is retried after the backoff", async () => {
    vi.useFakeTimers()
    try {
      createRenderer.mockResolvedValueOnce(null as never)
      createRenderer.mockRejectedValueOnce(new Error("lost"))
      const lease = await make()
      expect(await lease.acquire()).toBeNull()
      expect(await lease.acquire()).toBeNull() // inside the backoff: no new attempt
      expect(createRenderer).toHaveBeenCalledTimes(1)
      vi.advanceTimersByTime(RENDERER_RETRY_MS)
      expect(await lease.acquire()).toBeNull() // second attempt rejects
      expect(createRenderer).toHaveBeenCalledTimes(2)
      vi.advanceTimersByTime(RENDERER_RETRY_MS)
      expect(await lease.acquire()).not.toBeNull()
      expect(createRenderer).toHaveBeenCalledTimes(3)
    } finally {
      vi.useRealTimers()
    }
  })

  it("dispose frees the renderer and lets the next acquire start fresh", async () => {
    const lease = await make()
    await lease.acquire()
    lease.dispose()
    expect(dispose).toHaveBeenCalledTimes(1)
    expect(lease.peek()).toBeNull()
    expect(lease.canvas).toBeNull()
    await lease.acquire()
    expect(createRenderer).toHaveBeenCalledTimes(2)
  })
})
