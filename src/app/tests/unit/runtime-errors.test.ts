import { describe, it, expect, beforeEach, afterEach, vi } from "vitest"
import { clearErrorLog, recentErrors } from "@/shared/services/error-log.service"
import { getSnapshot, dismissToast } from "@/shared/components/ui/services/toast.service"
import { isIgnorableError, watchRuntimeErrors } from "../../services/runtime-errors.service"

let stop: () => void
beforeEach(() => {
  vi.useFakeTimers()
  clearErrorLog()
  stop = watchRuntimeErrors()
})
afterEach(() => {
  stop()
  getSnapshot().forEach(item => dismissToast(item.id))
  vi.useRealTimers()
})

const reject = (reason: unknown) => {
  const e = new Event("unhandledrejection") as PromiseRejectionEvent
  Object.defineProperty(e, "reason", { value: reason })
  window.dispatchEvent(e)
}

describe("runtime error watcher", () => {
  it("ignores cancelled jobs and the ResizeObserver notice", () => {
    expect(isIgnorableError(new DOMException("aborted", "AbortError"))).toBe(true)
    expect(isIgnorableError("ResizeObserver loop completed with undelivered notifications.")).toBe(true)
    expect(isIgnorableError(new Error("disk full"))).toBe(false)
  })

  it("toasts the first failure, then only logs the ones within 5 s", () => {
    reject(new Error("first"))
    reject(new Error("second"))
    expect(getSnapshot().map(i => i.description)).toEqual(["first"])
    expect(recentErrors()).toContain("second")
    vi.advanceTimersByTime(6000)
    reject(new Error("third"))
    expect(getSnapshot().map(i => i.description)).toEqual(["first", "third"])
  })

  it("does not toast an aborted request", () => {
    reject(new DOMException("aborted", "AbortError"))
    expect(getSnapshot()).toHaveLength(0)
  })
})
