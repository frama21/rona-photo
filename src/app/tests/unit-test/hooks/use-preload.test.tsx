/** The router warms the project screens while Welcome is idle, and stops warming when the app shell goes away. */
import { afterEach, describe, expect, it, vi } from "bun:test"
import { cleanup, renderHook } from "@testing-library/react"
import { mockModule } from "@/test/mock-module"

const stopIdle = vi.fn<() => void>()
const stopIntent = vi.fn<() => void>()
const warmRoutesWhenIdle = vi.fn<() => () => void>(() => stopIdle)
const watchPreloadIntent = vi.fn<() => () => void>(() => stopIntent)
await mockModule("@/app/router/services", () => ({ warmRoutesWhenIdle, watchPreloadIntent }))

import { usePreload } from "../../../router/hooks/usePreload"

afterEach(() => {
  cleanup()
  vi.clearAllMocks()
})

describe("usePreload", () => {
  it("starts the idle warm-up and the hover/focus watcher once on mount", () => {
    const { rerender } = renderHook(() => usePreload())
    rerender()
    expect(warmRoutesWhenIdle).toHaveBeenCalledTimes(1)
    expect(watchPreloadIntent).toHaveBeenCalledTimes(1)
    expect(stopIdle).not.toHaveBeenCalled()
  })

  it("stops both when it unmounts", () => {
    const { unmount } = renderHook(() => usePreload())
    unmount()
    expect(stopIdle).toHaveBeenCalledTimes(1)
    expect(stopIntent).toHaveBeenCalledTimes(1)
  })
})
