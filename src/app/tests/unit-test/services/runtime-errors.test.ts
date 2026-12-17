import { describe, it, expect, beforeEach, afterEach, vi } from "bun:test"
import { clearErrorLog, recentErrors } from "@/shared/services"
import { getSnapshot, dismissToast } from "@/shared/components/ui/services/toast.service"
import { isIgnorableError, watchRuntimeErrors } from "../../../services"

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

  it("reports an uncaught error from its error object, else from its message", () => {
    window.dispatchEvent(new ErrorEvent("error", { error: new Error("boom"), message: "ignored" }))
    expect(getSnapshot().map(i => i.description)).toEqual(["boom"])
    vi.advanceTimersByTime(6000)
    window.dispatchEvent(new ErrorEvent("error", { message: "only message" }))
    expect(getSnapshot().map(i => i.description)).toEqual(["boom", "only message"])
  })

  it("does not toast an aborted request", () => {
    reject(new DOMException("aborted", "AbortError"))
    expect(getSnapshot()).toHaveLength(0)
  })
})
