import { describe, it, expect, vi, afterEach } from "vitest"
import { canPrefetch, whenIdle } from "@/shared/helpers/prefetch.helpers"

afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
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
    vi.stubGlobal("requestIdleCallback", undefined)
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
