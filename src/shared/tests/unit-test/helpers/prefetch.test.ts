import { describe, it, expect, vi, afterEach } from "bun:test"
import { stubGlobal, unstubAllGlobals } from "@/test/globals"
import { canPrefetch, whenIdle } from "@/shared/helpers"

afterEach(() => {
  vi.useRealTimers()
  unstubAllGlobals()
})

describe("canPrefetch", () => {
  it("is false on Data Saver and true on a normal connection", () => {
    expect(canPrefetch({ connection: { saveData: true } } as never)).toBe(false)
    expect(canPrefetch({ connection: { saveData: false } } as never)).toBe(true)
  })
})

describe("whenIdle", () => {
  it("runs the work when idle (or soon after without requestIdleCallback), and can be cancelled", () => {
    vi.useFakeTimers()
    stubGlobal("requestIdleCallback", undefined)
    const fn = vi.fn()
    whenIdle(fn)
    vi.advanceTimersByTime(300)
    expect(fn).toHaveBeenCalledTimes(1)
    const cancelled = vi.fn()
    whenIdle(cancelled)()
    vi.advanceTimersByTime(300)
    expect(cancelled).not.toHaveBeenCalled()
  })
})
