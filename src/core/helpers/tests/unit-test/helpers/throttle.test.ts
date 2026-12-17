import { describe, it, expect, vi, beforeEach, afterEach } from "bun:test"
import { throttle } from "../../../throttle.helpers"

beforeEach(() => vi.useFakeTimers())
afterEach(() => vi.useRealTimers())

describe("throttle", () => {
  it("runs the first call now and collapses the burst into one trailing call with the last args", () => {
    const fn = vi.fn()
    const t = throttle(fn, 100)
    vi.advanceTimersByTime(1000) // performance.now() starts at 0: inside the first interval a call is deferred, not immediate
    t("a")
    expect(fn).toHaveBeenCalledWith("a")
    t("b")
    t("c")
    expect(fn).toHaveBeenCalledTimes(1)
    vi.advanceTimersByTime(100)
    expect(fn).toHaveBeenCalledTimes(2)
    expect(fn).toHaveBeenLastCalledWith("c")
  })
})

describe("throttle quirk (v1.3.0)", () => {
  it("defers even the very first call when it happens within one interval of page start", () => {
    const fn = vi.fn()
    const t = throttle(fn, 100)
    t("early")
    expect(fn).not.toHaveBeenCalled()
    vi.advanceTimersByTime(100)
    expect(fn).toHaveBeenCalledWith("early")
  })
})
