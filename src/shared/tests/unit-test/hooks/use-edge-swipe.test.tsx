import { describe, expect, it, vi } from "bun:test"
import { renderHook } from "@testing-library/react"
import { useEdgeSwipe } from "@/shared/hooks"

/** Dispatches a touch event on the window with the given touch points. */
function touch(type: string, ...points: Array<[number, number]>) {
  const e = new Event(type)
  Object.defineProperty(e, "touches", { value: points.map(([clientX, clientY]) => ({ clientX, clientY })) })
  window.dispatchEvent(e)
}

describe("useEdgeSwipe", () => {
  it("fires once for a touch that starts at the left edge and moves far enough to the right", () => {
    const onSwipe = vi.fn()
    renderHook(() => useEdgeSwipe(onSwipe))
    touch("touchstart", [5, 100])
    touch("touchmove", [30, 100])
    expect(onSwipe).not.toHaveBeenCalled() // not far enough yet
    touch("touchmove", [70, 110])
    touch("touchmove", [120, 110])
    expect(onSwipe).toHaveBeenCalledTimes(1)
  })

  it("ignores touches that start away from the edge, mostly vertical moves, and multi-finger touches", () => {
    const onSwipe = vi.fn()
    renderHook(() => useEdgeSwipe(onSwipe))
    touch("touchstart", [200, 100])
    touch("touchmove", [300, 100])
    touch("touchend")

    touch("touchstart", [5, 100])
    touch("touchmove", [80, 300]) // more vertical than horizontal
    touch("touchend")

    touch("touchstart", [5, 100], [300, 100])
    touch("touchmove", [90, 100])
    expect(onSwipe).not.toHaveBeenCalled()
  })

  it("stops tracking when the touch ends or is cancelled", () => {
    const onSwipe = vi.fn()
    renderHook(() => useEdgeSwipe(onSwipe))
    touch("touchstart", [5, 100])
    touch("touchend")
    touch("touchmove", [100, 100])
    touch("touchstart", [5, 100])
    touch("touchcancel")
    touch("touchmove", [100, 100])
    expect(onSwipe).not.toHaveBeenCalled()
  })

  it("honours the edge width and distance options and calls the latest callback", () => {
    const first = vi.fn()
    const second = vi.fn()
    const { rerender } = renderHook(({ cb }) => useEdgeSwipe(cb, { edgeWidth: 40, minDistance: 20 }), {
      initialProps: { cb: first }
    })
    rerender({ cb: second })
    touch("touchstart", [35, 0])
    touch("touchmove", [60, 0])
    expect(first).not.toHaveBeenCalled()
    expect(second).toHaveBeenCalledTimes(1)
  })

  it("does nothing while disabled and stops listening on unmount", () => {
    const onSwipe = vi.fn()
    const off = renderHook(() => useEdgeSwipe(onSwipe, { enabled: false }))
    touch("touchstart", [5, 0])
    touch("touchmove", [100, 0])
    expect(onSwipe).not.toHaveBeenCalled()
    off.unmount()

    const on = renderHook(() => useEdgeSwipe(onSwipe))
    on.unmount()
    touch("touchstart", [5, 0])
    touch("touchmove", [100, 0])
    expect(onSwipe).not.toHaveBeenCalled()
  })
})
