/** View geometry of the Develop viewer: fit and zoom scale, crop mapping, zoom around a point, wheel, Navigator viewport. */
import { afterEach, beforeEach, describe, expect, it, vi } from "bun:test"
import { act, cleanup, renderHook } from "@testing-library/react"
import { stubGlobal, unstubAllGlobals } from "@/test/globals"
import { resetStore } from "../../../../../test/store-test-utils"
import { MAX_ZOOM, MIN_ZOOM } from "@/app/config"
import { useEditorStore } from "../../../stores"
import { useViewerGeometry } from "../../../components/viewer/hooks/useViewerGeometry"

const ed = () => useEditorStore.getState()

/** A ResizeObserver the test drives: `resize` reports a container size to every live observer. */
const observers = new Set<{ cb: (e: unknown[]) => void; disconnected: boolean }>()
class FakeResizeObserver {
  private readonly entry = { cb: (_e: unknown[]) => {}, disconnected: false }
  constructor(cb: (e: unknown[]) => void) {
    this.entry.cb = cb
    observers.add(this.entry)
  }
  observe() {}
  disconnect() {
    this.entry.disconnected = true
    observers.delete(this.entry)
  }
}
const resize = (width: number, height: number) =>
  act(() => observers.forEach(o => o.cb([{ contentRect: { width, height } }])))

/** An element whose box the test sets (the fake DOM has no layout). */
function box(left: number, top: number, width: number, height: number) {
  const el = document.createElement("div")
  el.getBoundingClientRect = () => ({
    left,
    top,
    width,
    height,
    right: left + width,
    bottom: top + height,
    x: left,
    y: top,
    toJSON() {}
  })
  document.body.append(el)
  return el
}

let stage: HTMLDivElement
let wrapper: HTMLDivElement
function mount(output = { width: 2000, height: 1000 }) {
  return renderHook(({ out }) => useViewerGeometry({ current: stage }, { current: wrapper }, out), {
    initialProps: { out: output }
  })
}

beforeEach(() => {
  observers.clear()
  stubGlobal("ResizeObserver", FakeResizeObserver)
  resetStore(["a"])
  useEditorStore.setState(useEditorStore.getInitialState(), true)
  ed().openInEditor("a")
  stage = box(0, 0, 1000, 500)
  wrapper = box(100, 50, 800, 400)
})
afterEach(() => {
  cleanup()
  unstubAllGlobals()
  stage.remove()
  wrapper.remove()
})

describe("size and scale", () => {
  it("shows the photo at scale 1 until the container has a size, and reports no output for an empty frame", () => {
    const { result, rerender } = mount()
    expect(result.current.displayScale).toBe(1)
    expect([result.current.dispW, result.current.dispH]).toEqual([2000, 1000])
    expect(result.current.hasOutput).toBe(true)
    rerender({ out: { width: 0, height: 0 } })
    expect(result.current.hasOutput).toBe(false)
  })

  it("fits the photo to the container once it is measured, and follows the container", () => {
    const { result } = mount()
    resize(1000, 400)
    expect(result.current.displayScale).toBeCloseTo(0.4)
    expect([result.current.dispW, result.current.dispH]).toEqual([800, 400])
    expect([result.current.containerW, result.current.containerH]).toEqual([1000, 400])
    resize(400, 400)
    expect(result.current.displayScale).toBeCloseTo(0.2)
    expect(result.current.viewRef.current.fit).toBeCloseTo(0.2)
  })

  it("uses the zoom factor instead of the fit when zoomed", () => {
    const { result } = mount()
    resize(1000, 400)
    act(() => ed().setZoom(0.5))
    expect(result.current.displayScale).toBe(0.5)
    expect(result.current.dispRef.current).toEqual({ dispW: 1000, dispH: 500 })
    expect(result.current.viewRef.current.displayScale).toBe(0.5)
  })

  it("scales the full frame up by the crop when the crop is applied, but not while the crop tool is open", () => {
    ed().setAdjustment("crop.rect", { x: 0.25, y: 0.25, width: 0.5, height: 0.25 })
    ed().setAdjustment("crop.enabled", true)
    const { result } = mount({ width: 1000, height: 500 })
    expect([result.current.fullDispW, result.current.fullDispH]).toEqual([2000, 2000])
    act(() => ed().setActiveTool("crop"))
    expect([result.current.fullDispW, result.current.fullDispH]).toEqual([1000, 500])
  })

  it("handles a crop rect without size", () => {
    ed().setAdjustment("crop.rect", { x: 0, y: 0, width: 0, height: 0 })
    ed().setAdjustment("crop.enabled", true)
    const { result } = mount({ width: 1000, height: 500 })
    expect([result.current.fullDispW, result.current.fullDispH]).toEqual([1000, 500])
  })
})

describe("leaving the crop tool", () => {
  it("shows the cropped photo fitted again", () => {
    mount()
    act(() => ed().setActiveTool("crop"))
    act(() => {
      ed().setZoom(3)
      ed().setPan({ x: 40, y: 10 })
    })
    act(() => ed().setActiveTool("none"))
    expect(ed().zoom).toBe(0)
    expect(ed().pan).toEqual({ x: 0, y: 0 })
  })

  it("keeps a zoom chosen outside the crop tool", () => {
    mount()
    act(() => ed().setZoom(3))
    act(() => ed().setActiveTool("brush"))
    expect(ed().zoom).toBe(3)
  })
})

describe("Navigator viewport", () => {
  it("publishes the visible part of the photo, centred when it fits", () => {
    mount()
    resize(1000, 400)
    expect(ed().viewport).toEqual({ cx: 0.5, cy: 0.5, w: 1, h: 1 })
  })

  it("publishes the zoomed-in part, moved by the pan and kept inside the photo", () => {
    mount()
    resize(1000, 400)
    act(() => ed().setZoom(1))
    expect(ed().viewport.w).toBeCloseTo(0.5)
    expect(ed().viewport.h).toBeCloseTo(0.4)
    act(() => ed().setPan({ x: 500, y: -200 }))
    expect(ed().viewport.cx).toBeCloseTo(0.25)
    expect(ed().viewport.cy).toBeCloseTo(0.7)
    act(() => ed().setPan({ x: 99999, y: -99999 }))
    expect(ed().viewport.cx).toBeCloseTo(0.25) // as far as the left edge allows
    expect(ed().viewport.cy).toBeCloseTo(0.8)
  })

  it("publishes nothing for an empty frame", () => {
    ed().setViewport({ cx: 0.1, cy: 0.1, w: 0.2, h: 0.2 })
    mount({ width: 0, height: 0 })
    expect(ed().viewport).toEqual({ cx: 0.1, cy: 0.1, w: 0.2, h: 0.2 })
  })
})

describe("coordinate mapping", () => {
  it("maps a screen point to the photo through the wrapper's box", () => {
    const { result } = mount()
    expect(result.current.toImage(500, 250)).toEqual({ x: 0.5, y: 0.5 })
    expect(result.current.toImage(100, 50)).toEqual({ x: 0, y: 0 })
  })

  it("maps into the cropped part once the crop is applied, and not inside the crop tool", () => {
    ed().setAdjustment("crop.rect", { x: 0.2, y: 0.4, width: 0.5, height: 0.5 })
    ed().setAdjustment("crop.enabled", true)
    const { result } = mount()
    const p = result.current.toImage(500, 250)
    expect(p.x).toBeCloseTo(0.45)
    expect(p.y).toBeCloseTo(0.65)
    act(() => ed().setActiveTool("crop"))
    expect(result.current.toImage(500, 250)).toEqual({ x: 0.5, y: 0.5 })
  })

  it("maps to the origin when there is no wrapper or it has no size", () => {
    const { result } = mount()
    wrapper.getBoundingClientRect = () => ({ left: 0, top: 0, width: 0, height: 0 }) as DOMRect
    expect(result.current.toImage(10, 10)).toEqual({ x: 0, y: 0 })
    const { result: bare } = renderHook(() =>
      useViewerGeometry({ current: stage }, { current: null }, { width: 10, height: 10 })
    )
    expect(bare.current.toImage(10, 10)).toEqual({ x: 0, y: 0 })
  })

  it("maps a photo point to display pixels, relative to the crop when it is applied", () => {
    const { result, unmount } = mount({ width: 1000, height: 500 })
    expect(result.current.toDisplay({ x: 0.5, y: 0.5 })).toEqual({ x: 500, y: 250 })
    unmount()
    ed().setAdjustment("crop.rect", { x: 0.5, y: 0, width: 0.5, height: 0.5 })
    ed().setAdjustment("crop.enabled", true)
    const { result: cropped } = mount({ width: 1000, height: 500 })
    expect(cropped.current.toDisplay({ x: 0.75, y: 0.25 })).toEqual({ x: 500, y: 250 })
  })
})

describe("zoom around a point", () => {
  it("zooms and pans so the point under the pointer stays put", () => {
    const { result } = mount()
    act(() => result.current.zoomAround(2, 500, 250))
    // The pointer is at the wrapper's middle and the stage's middle: no pan needed.
    expect(ed().zoom).toBe(2)
    expect(ed().pan.x).toBeCloseTo(0)
    expect(ed().pan.y).toBeCloseTo(0)
    act(() => result.current.zoomAround(2, 900, 250)) // right of the middle
    expect(ed().pan.x).toBeCloseTo(400 - (0.5 + 0.5 / 1) * 0 - (800 / 800 - 0.5) * 2000 * 2)
  })

  it("clamps the zoom to its limits", () => {
    const { result } = mount()
    act(() => result.current.zoomAround(1000, 500, 250))
    expect(ed().zoom).toBe(MAX_ZOOM)
    act(() => result.current.zoomAround(0.0001, 500, 250))
    expect(ed().zoom).toBe(MIN_ZOOM)
  })

  it("does nothing without a stage, a wrapper or a measurable wrapper", () => {
    const { result } = mount()
    wrapper.getBoundingClientRect = () => ({ left: 0, top: 0, width: 0, height: 0 }) as DOMRect
    act(() => result.current.zoomAround(2, 10, 10))
    expect(ed().zoom).toBe(0)
    const { result: bare } = renderHook(() =>
      useViewerGeometry({ current: null }, { current: wrapper }, { width: 10, height: 10 })
    )
    act(() => bare.current.zoomAround(2, 10, 10))
    expect(ed().zoom).toBe(0)
  })

  it("toggles between fit and 100% around the point", () => {
    const { result } = mount()
    act(() => result.current.toggleFit100(500, 250))
    expect(ed().zoom).toBe(1)
    act(() => ed().setPan({ x: 7, y: 7 }))
    act(() => result.current.toggleFit100(500, 250))
    expect(ed().zoom).toBe(0)
    expect(ed().pan).toEqual({ x: 0, y: 0 })
  })
})

describe("wheel", () => {
  const wheel = (init: WheelEventInit) => {
    const e = new WheelEvent("wheel", { bubbles: true, cancelable: true, ...init })
    // The fake DOM's WheelEvent drops some of the mouse fields: set them on the event itself.
    for (const key of ["ctrlKey", "metaKey", "clientX", "clientY"] as const) {
      if (init[key] !== undefined) Object.defineProperty(e, key, { value: init[key] })
    }
    act(() => void stage.dispatchEvent(e))
    return e
  }

  it("Ctrl (or a trackpad pinch) zooms around the cursor, exponentially in the delta", () => {
    const { result } = mount()
    resize(1000, 500)
    const e = wheel({ ctrlKey: true, deltaY: -100, clientX: 500, clientY: 250 })
    expect(e.defaultPrevented).toBe(true)
    expect(ed().zoom).toBeCloseTo(result.current.viewRef.current.fit * Math.exp(1), 5)
    const before = ed().zoom
    wheel({ metaKey: true, deltaY: 100, clientX: 500, clientY: 250 })
    expect(ed().zoom).toBeCloseTo(before * Math.exp(-1), 5)
  })

  it("a plain wheel pans while zoomed in", () => {
    mount()
    resize(1000, 500)
    act(() => ed().setZoom(2))
    wheel({ deltaX: 10, deltaY: 30 })
    expect(ed().pan).toEqual({ x: -10, y: -30 })
  })

  it("a plain wheel does nothing at the fit, but still stops the page from scrolling", () => {
    mount()
    resize(1000, 500)
    const e = wheel({ deltaX: 10, deltaY: 30 })
    expect(e.defaultPrevented).toBe(true)
    expect(ed().pan).toEqual({ x: 0, y: 0 })
  })

  it("stops listening and watching the container on unmount", () => {
    const { unmount } = mount()
    expect(observers.size).toBe(1)
    unmount()
    expect(observers.size).toBe(0)
    act(() => ed().setZoom(2))
    wheel({ deltaX: 10, deltaY: 30 })
    expect(ed().pan).toEqual({ x: 0, y: 0 })
    vi.restoreAllMocks()
  })
})
