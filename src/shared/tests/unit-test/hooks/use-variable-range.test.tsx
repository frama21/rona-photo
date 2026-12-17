import { afterEach, describe, expect, it } from "bun:test"
import { act, renderHook } from "@testing-library/react"
import { useVariableRange } from "@/shared/hooks"
import { installFakeObservers, makeScroller } from "@/test/fake-scroller"
import { unstubAllGlobals } from "@/test/globals"

afterEach(() => unstubAllGlobals())

/** Renders the hook on `el`, rows estimated at 100 px; the ref stays the same object across renders. */
function mount(el: HTMLElement | null, over: { count?: number; gap?: number } = {}) {
  const scrollRef = { current: el }
  const estimate = (_: number) => 100
  return renderHook(
    (p: { count: number; gap?: number }) => useVariableRange({ scrollRef, estimate, overscan: 1, ...p }),
    { initialProps: { count: 100, ...over } }
  )
}
const indexes = (items: Array<{ index: number }>) => items.map(i => i.index)

describe("useVariableRange", () => {
  it("renders the rows around the viewport from the estimates, positioned one after the other", () => {
    installFakeObservers()
    const { result } = mount(makeScroller({ clientHeight: 250 }))
    expect(indexes(result.current.items)).toEqual([0, 1, 2, 3])
    expect(result.current.items[2]).toEqual({ index: 2, start: 200 })
    expect(result.current.totalSize).toBe(10_000)
  })

  it("accounts for the gap between rows without counting one after the last", () => {
    installFakeObservers()
    const { result } = mount(makeScroller({ clientHeight: 250 }), { count: 3, gap: 10 })
    expect(result.current.items.map(i => i.start)).toEqual([0, 110, 220])
    expect(result.current.totalSize).toBe(320)
  })

  it("is empty for an empty list, without a scroll element, or while the viewport has no height", () => {
    installFakeObservers()
    const empty = mount(makeScroller({ clientHeight: 250 }), { count: 0 })
    expect(empty.result.current.items).toEqual([])
    expect(empty.result.current.totalSize).toBe(0)
    expect(mount(null).result.current.items).toEqual([])
    expect(mount(makeScroller()).result.current.items).toEqual([])
  })

  it("follows the scroll position once per frame and the viewport size on resize", () => {
    const { flushFrames, fireResize } = installFakeObservers()
    const el = makeScroller({ clientHeight: 250 })
    const { result } = mount(el)
    el.scrollTop = 1000
    act(() => {
      el.dispatchEvent(new Event("scroll"))
      el.scrollTop = 1050
      el.dispatchEvent(new Event("scroll")) // replaces the pending frame
      flushFrames()
    })
    expect(indexes(result.current.items)).toEqual([9, 10, 11, 12, 13, 14])
    Object.assign(el, { clientHeight: 120 })
    act(() => fireResize(el))
    expect(indexes(result.current.items)).toEqual([9, 10, 11, 12])
  })

  it("replaces an estimate with the measured height of a rendered row and shifts the rows after it", () => {
    const { fireResize } = installFakeObservers()
    const { result } = mount(makeScroller({ clientHeight: 250 }))
    const row = document.createElement("div")
    act(() => result.current.measureRef(1)(row))
    expect(row.dataset.row).toBe("1")

    act(() => fireResize(row, 180.2)) // rounded up
    expect(result.current.items[2].start).toBe(100 + 181)
    expect(result.current.totalSize).toBe(10_000 - 100 + 181)

    // The same height again changes nothing; measureRef(null) (a row unmounting) is ignored.
    const before = result.current.items
    act(() => fireResize(row, 180.2))
    expect(result.current.items).toBe(before)
    expect(() => result.current.measureRef(1)(null)).not.toThrow()
  })

  it("ignores a row that reports no height and uses the content box when there is no border box", () => {
    const { fireResize } = installFakeObservers()
    const { result } = mount(makeScroller({ clientHeight: 250 }))
    const row = document.createElement("div")
    act(() => result.current.measureRef(0)(row))
    act(() => fireResize(row, 0))
    expect(result.current.items[1].start).toBe(100)
    act(() => fireResize(row)) // size undefined: borderBoxSize missing, contentRect.height 0
    expect(result.current.items[1].start).toBe(100)
  })

  it("stops observing on unmount", () => {
    const { observerCount } = installFakeObservers()
    const { unmount } = mount(makeScroller({ clientHeight: 250 }))
    expect(observerCount()).toBe(2) // the viewport and the rows
    unmount()
    expect(observerCount()).toBe(0)
  })
})
