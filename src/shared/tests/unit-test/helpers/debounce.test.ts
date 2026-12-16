import { describe, it, expect, vi, beforeEach, afterEach } from "vitest"
import { debounce } from "@/shared/helpers"

beforeEach(() => vi.useFakeTimers())
afterEach(() => vi.useRealTimers())

describe("debounce", () => {
  it("fires once with the last arguments after the quiet period", () => {
    const fn = vi.fn()
    const d = debounce(fn, 100)
    d(1)
    d(2)
    vi.advanceTimersByTime(99)
    expect(fn).not.toHaveBeenCalled()
    vi.advanceTimersByTime(1)
    expect(fn).toHaveBeenCalledExactlyOnceWith(2)
  })

  it("flush runs a pending call immediately; cancel drops it", () => {
    const fn = vi.fn()
    const d = debounce(fn, 100)
    d("x")
    d.flush()
    expect(fn).toHaveBeenCalledWith("x")
    d.flush()
    expect(fn).toHaveBeenCalledTimes(1)
    d("y")
    d.cancel()
    vi.advanceTimersByTime(500)
    expect(fn).toHaveBeenCalledTimes(1)
  })
})
