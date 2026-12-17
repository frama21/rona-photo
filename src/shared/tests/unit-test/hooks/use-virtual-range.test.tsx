import { afterEach, describe, expect, it } from "bun:test"
import { act, renderHook } from "@testing-library/react"
import { useVirtualRange } from "@/shared/hooks"
import { savedOffsets } from "@/shared/services"
import { installFakeObservers, makeScroller } from "@/test/fake-scroller"
import { stubGlobal, unstubAllGlobals } from "@/test/globals"

afterEach(() => {
  unstubAllGlobals()
  savedOffsets.clear()
  delete document.documentElement.dataset.reduceMotion
})

const base = { count: 1000, itemSize: 100, overscan: 2 }

/** Renders the hook on `el` with a ref that stays the same object across renders (as a real `useRef` does). */
function mount(el: HTMLElement | null, extra: Partial<Parameters<typeof useVirtualRange>[0]> = {}) {
  const scrollRef = { current: el }
  return renderHook(
    (over: Partial<Parameters<typeof useVirtualRange>[0]>) =>
      useVirtualRange({ scrollRef, ...base, ...extra, ...over }),
    { initialProps: {} }
  )
}
const indexes = (items: Array<{ index: number }>) => items.map(i => i.index)

describe("useVirtualRange: window", () => {
  it("renders the viewport's items plus overscan at their offsets, inside the full scroll size", () => {
    installFakeObservers()
    const el = makeScroller({ clientHeight: 500 })
    const { result } = mount(el)
    expect(indexes(result.current.items)).toEqual([0, 1, 2, 3, 4, 5, 6])
    expect(result.current.items[3]).toEqual({ index: 3, start: 300 })
    expect(result.current.totalSize).toBe(100_000)
  })

  it("renders nothing without a scroll element or while the viewport has no size", () => {
    installFakeObservers()
    const none = mount(null)
    expect(none.result.current.items).toEqual([])
    const hidden = mount(makeScroller())
    expect(hidden.result.current.items).toEqual([])
  })

  it("follows the scroll position once per frame and the viewport size when it is resized", () => {
    const { flushFrames, fireResize } = installFakeObservers()
    const el = makeScroller({ clientHeight: 500 })
    const { result } = mount(el)

    el.scrollTop = 1000
    act(() => {
      el.dispatchEvent(new Event("scroll"))
      el.scrollTop = 1050
      el.dispatchEvent(new Event("scroll")) // the first frame request is replaced
      flushFrames()
    })
    expect(indexes(result.current.items)[0]).toBe(8)
    expect(result.current.items.at(-1)?.index).toBe(17)

    Object.assign(el, { clientHeight: 300 })
    act(() => fireResize(el))
    expect(result.current.items.at(-1)?.index).toBe(15)
  })

  it("horizontal lists read the width and scrollLeft", () => {
    const { flushFrames } = installFakeObservers()
    const el = makeScroller({ clientHeight: 50, clientWidth: 500 })
    const { result } = mount(el, { horizontal: true })
    expect(result.current.items.at(-1)?.index).toBe(6)
    el.scrollLeft = 2000
    act(() => {
      el.dispatchEvent(new Event("scroll"))
      flushFrames()
    })
    expect(result.current.items[0].index).toBe(18)
  })

  it("ignores the scroll event of a hidden element and stops listening on unmount", () => {
    const { flushFrames, observerCount } = installFakeObservers()
    const el = makeScroller({ clientHeight: 500 })
    const { result, unmount } = mount(el)
    Object.assign(el, { clientHeight: 0, scrollTop: 0 })
    act(() => {
      el.dispatchEvent(new Event("scroll"))
      flushFrames()
    })
    expect(indexes(result.current.items)).toEqual([0, 1, 2, 3, 4, 5, 6])

    expect(observerCount()).toBe(1)
    unmount()
    expect(observerCount()).toBe(0)
    Object.assign(el, { clientHeight: 500, scrollTop: 3000 })
    el.dispatchEvent(new Event("scroll"))
    flushFrames() // nothing queued: the frame was cancelled and the listener removed
  })
})

describe("useVirtualRange: restoreKey", () => {
  it("scrolls back to the saved offset once the content is long enough, and keeps saving the offset", () => {
    const { flushFrames } = installFakeObservers()
    savedOffsets.set("lib", 3000)
    const el = makeScroller({ clientHeight: 500 })
    const { result } = mount(el, { restoreKey: "lib" })
    expect(el.scrollTop).toBe(3000)
    expect(result.current.items[0].index).toBe(28)

    el.scrollTop = 4000
    act(() => {
      el.dispatchEvent(new Event("scroll"))
      flushFrames()
    })
    expect(savedOffsets.get("lib")).toBe(4000)
  })

  it("waits while the content is too short to reach the saved offset", () => {
    installFakeObservers()
    savedOffsets.set("lib", 3000)
    const el = makeScroller({ clientHeight: 500 })
    const { result, rerender } = mount(el, { restoreKey: "lib", count: 10 })
    expect(el.scrollTop).toBe(0)
    rerender({ count: 1000 })
    expect(el.scrollTop).toBe(3000)
    expect(result.current.totalSize).toBe(100_000)
  })

  it("gives up the restore once the user has scrolled", () => {
    const { flushFrames } = installFakeObservers()
    savedOffsets.set("lib", 3000)
    const el = makeScroller({ clientHeight: 500 })
    const { rerender } = mount(el, { restoreKey: "lib", count: 10 })
    act(() => {
      el.dispatchEvent(new Event("scroll"))
      flushFrames()
    })
    rerender({ count: 1000 })
    expect(el.scrollTop).toBe(0)
  })

  it("restores along the horizontal axis too", () => {
    installFakeObservers()
    savedOffsets.set("strip", 1200)
    const el = makeScroller({ clientHeight: 50, clientWidth: 400 })
    mount(el, { horizontal: true, restoreKey: "strip" })
    expect(el.scrollLeft).toBe(1200)
    expect(el.scrollTop).toBe(0)
  })
})

describe("useVirtualRange: scrollToIndex", () => {
  it("does nothing without an element or when the item is already in view", () => {
    installFakeObservers()
    const none = mount(null)
    expect(() => none.result.current.scrollToIndex(5)).not.toThrow()

    const el = makeScroller({ clientHeight: 500 })
    const { result } = mount(el)
    result.current.scrollToIndex(2)
    expect(el.scrollTo).not.toHaveBeenCalled()
  })

  it("glides to a nearby item and jumps at once to a far one", () => {
    installFakeObservers()
    const el = makeScroller({ clientHeight: 500 })
    const { result } = mount(el)
    result.current.scrollToIndex(6) // ends at 700, 200 px past the viewport: a glide
    expect(el.scrollTo).toHaveBeenLastCalledWith({ top: 200, behavior: "smooth" })
    result.current.scrollToIndex(500, "start")
    expect(el.scrollTo).toHaveBeenLastCalledWith({ top: 50_000, behavior: "auto" })
  })

  it("glides instantly under reduced motion and scrolls sideways in a horizontal list", () => {
    installFakeObservers()
    stubGlobal("matchMedia", (q: string) => ({ matches: q.includes("reduce") }))
    const el = makeScroller({ clientHeight: 50, clientWidth: 500 })
    const { result } = mount(el, { horizontal: true })
    result.current.scrollToIndex(6)
    expect(el.scrollTo).toHaveBeenLastCalledWith({ left: 200, behavior: "auto" })
  })
})
