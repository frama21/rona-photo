/** The histogram: canvas drawing, clipping flags, the pointer drag zones and the exposure readout. */
import { afterEach, beforeEach, describe, expect, it, vi } from "bun:test"
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react"
import { mockModule } from "@/test/mock-module"
import { resetStore } from "@/test/store-test-utils"
import { installFakeObservers } from "@/test/fake-scroller"
import { stubGetter, stubGlobal, unstubAllGlobals } from "@/test/globals"
import { useAppStore } from "@/app/stores"
import type { HistogramData } from "@/core/render"

const announce = vi.fn<(message: string) => void>()
await mockModule("@/shared/components/a11y", () => ({ announce: (m: string) => announce(m) }))

const { HistogramWidget } = await import("../../components/HistogramWidget")
const { HistogramZones } = await import("../../components/HistogramZones")
const { ExifReadout } = await import("../../components/ExifReadout")
const { MobileHistogramOverlay } = await import("../../components/MobileHistogramOverlay")
const { clippedChannelNames, draw, zoneAt, zoneJustify } = await import("../../helpers/histogram-widget.helpers")
const { setHistogram } = await import("../../../../services")
const { useEditorStore } = await import("../../../../stores")
const { t } = await import("@/shared/i18n")

const none = { r: false, g: false, b: false }
/** A histogram whose luma sits in the given 0..255 bin. */
function histogram(over: Partial<HistogramData> = {}, lumaBin = 128): HistogramData {
  const bins = () => new Uint32Array(256).fill(1)
  const luma = new Uint32Array(256)
  luma[lumaBin] = 100
  return {
    r: bins(),
    g: bins(),
    b: bins(),
    luma,
    maxCount: 10,
    clippedShadows: false,
    clippedHighlights: false,
    clippedShadowsChannels: none,
    clippedHighlightsChannels: none,
    ...over
  }
}

/** A recording 2D context. */
function makeContext() {
  const fills: string[] = []
  const alphaAtFill: number[] = []
  const ctx = {
    globalAlpha: 1,
    globalCompositeOperation: "source-over",
    set fillStyle(v: string) {
      fills.push(v)
    },
    setTransform: vi.fn(),
    clearRect: vi.fn(),
    beginPath: vi.fn(),
    moveTo: vi.fn(),
    lineTo: vi.fn(),
    quadraticCurveTo: vi.fn(),
    closePath: vi.fn(),
    fill: vi.fn(() => void alphaAtFill.push(ctx.globalAlpha)),
    drawImage: vi.fn()
  }
  return { ctx, fills, alphaAtFill }
}

let drawing = makeContext()
let cssSize = { w: 200, h: 80 }
let dpr = 1
const dprListeners = new Set<() => void>()
let observers: ReturnType<typeof installFakeObservers>
const realGetContext = HTMLCanvasElement.prototype.getContext

function setupCanvas(): void {
  observers = installFakeObservers()
  stubGetter(HTMLElement.prototype, "clientWidth", () => cssSize.w)
  stubGetter(HTMLElement.prototype, "clientHeight", () => cssSize.h)
  stubGetter(window, "devicePixelRatio", () => dpr)
  stubGlobal("getComputedStyle", () => ({ getPropertyValue: (token: string) => ` rgb(${token}) ` }))
  stubGetter(window, "matchMedia", () => (query: string) => ({
    media: query,
    matches: false,
    addEventListener: (_: string, l: () => void) => dprListeners.add(l),
    removeEventListener: (_: string, l: () => void) => dprListeners.delete(l)
  }))
  HTMLCanvasElement.prototype.getContext = (() => drawing.ctx) as never
}

const ed = () => useEditorStore.getState()
const canvas = () => document.querySelector("canvas") as HTMLCanvasElement

beforeEach(() => {
  drawing = makeContext()
  cssSize = { w: 200, h: 80 }
  dpr = 1
  dprListeners.clear()
  announce.mockClear()
  resetStore(["a"])
  useEditorStore.setState(useEditorStore.getInitialState(), true)
  setHistogram(null)
  setupCanvas()
})
afterEach(() => {
  cleanup()
  setHistogram(null)
  unstubAllGlobals()
  HTMLCanvasElement.prototype.getContext = realGetContext
})

describe("zoneAt and clippedChannelNames", () => {
  it("maps the position across the histogram to one of five equal zones, clamped to the ends", () => {
    expect([-1, 0, 0.19, 0.2, 0.5, 0.79, 0.8, 1, 2].map(f => zoneAt(f).label)).toEqual([
      "Blacks",
      "Blacks",
      "Blacks",
      "Shadows",
      "Exposure",
      "Highlights",
      "Whites",
      "Whites",
      "Whites"
    ])
  })

  it("names the clipped channels in order, and none when nothing clipped", () => {
    expect(clippedChannelNames({ r: true, g: false, b: true }, t)).toBe("Red, Blue")
    expect(clippedChannelNames({ r: true, g: true, b: true }, t)).toBe("Red, Green, Blue")
    expect(clippedChannelNames(none, t)).toBe("")
  })
})

describe("zoneJustify", () => {
  it("pins the end zones to the box edges and centres the rest", () => {
    expect([0, 1, 2, 3, 4].map(i => zoneJustify(i, 5))).toEqual([
      "justify-start",
      "justify-center",
      "justify-center",
      "justify-center",
      "justify-end"
    ])
  })
})

describe("draw", () => {
  it("sizes the backing store to the device pixels and paints three translucent screen-blended areas", () => {
    dpr = 2
    const el = document.createElement("canvas")
    draw(el, histogram())
    expect([el.width, el.height]).toEqual([400, 160])
    expect(drawing.ctx.setTransform).toHaveBeenCalledWith(2, 0, 0, 2, 0, 0)
    expect(drawing.ctx.clearRect).toHaveBeenCalledWith(0, 0, 200, 80)
    expect(drawing.fills).toEqual(["rgb(--danger)", "rgb(--success)", "rgb(--accent-blue)"])
    expect(drawing.alphaAtFill).toEqual([0.55, 0.55, 0.55])
    expect(drawing.ctx.globalAlpha).toBe(1)
    expect(drawing.ctx.globalCompositeOperation).toBe("source-over")
  })

  it("draws nothing for a canvas with no size or no 2D context", () => {
    const el = document.createElement("canvas")
    cssSize = { w: 0, h: 80 }
    draw(el, histogram())
    expect(drawing.ctx.clearRect).not.toHaveBeenCalled()
    cssSize = { w: 200, h: 80 }
    HTMLCanvasElement.prototype.getContext = (() => null) as never
    expect(() => draw(el, histogram())).not.toThrow()
    expect(drawing.ctx.clearRect).not.toHaveBeenCalled()
  })

  it("clamps a clipping spike to full height instead of flattening the rest", () => {
    const data = histogram({ maxCount: 1 })
    data.r[255] = 1_000_000
    draw(document.createElement("canvas"), data)
    const ys = drawing.ctx.lineTo.mock.calls.map(c => c[1])
    expect(Math.min(...ys)).toBeGreaterThanOrEqual(0)
    expect(ys.every(y => y <= 80)).toBe(true)
  })
})

describe("HistogramWidget", () => {
  it("waits with a note while the first histogram is computed", () => {
    render(<HistogramWidget />)
    expect(canvas()).toBeNull()
    expect(screen.getAllByText("No histogram data").length).toBeGreaterThan(0)
  })

  it("draws the histogram and describes it in words for screen readers", () => {
    setHistogram(histogram({ clippedShadows: true }, 10))
    render(<HistogramWidget />)
    expect(drawing.ctx.fill).toHaveBeenCalledTimes(3)
    const box = screen.getByRole("group", { name: "Histogram" })
    expect(document.getElementById(box.getAttribute("aria-describedby")!)?.textContent).toBe(
      "Mostly shadows; Shadows are clipped; no highlight clipping"
    )
  })

  it("redraws when new data arrives, when the canvas resizes and when the pixel ratio changes", () => {
    setHistogram(histogram())
    render(<HistogramWidget />)
    expect(drawing.ctx.clearRect).toHaveBeenCalledTimes(1)
    act(() => observers.fireResize(canvas()))
    expect(drawing.ctx.clearRect).toHaveBeenCalledTimes(2)
    act(() => dprListeners.forEach(l => l()))
    expect(drawing.ctx.clearRect).toHaveBeenCalledTimes(3)
    act(() => setHistogram(histogram({}, 200)))
    expect(drawing.ctx.clearRect).toHaveBeenCalledTimes(4)
  })

  it("stops watching the canvas and the pixel ratio when it goes away", () => {
    setHistogram(histogram())
    const { unmount } = render(<HistogramWidget />)
    expect(observers.observerCount()).toBe(1)
    expect(dprListeners.size).toBe(1)
    unmount()
    expect(observers.observerCount()).toBe(0)
    expect(dprListeners.size).toBe(0)
  })

  it("names the clipped channels on the clipping triangles", () => {
    setHistogram(
      histogram({
        clippedShadows: true,
        clippedShadowsChannels: { r: true, g: false, b: true },
        clippedHighlights: false
      })
    )
    render(<HistogramWidget />)
    expect(screen.getByRole("img", { name: "Shadow clipping: Red, Blue" })).toBeTruthy()
    expect(screen.getByRole("img", { name: "Highlight clipping" })).toBeTruthy()
    expect(screen.getByRole("img", { name: "Shadow clipping: Red, Blue" }).className).toContain(
      "text-status-warning"
    )
    expect(screen.getByRole("img", { name: "Highlight clipping" }).className).not.toContain("text-status-warning")
  })

  it("is shorter on a phone, and 128 px tall when bleeding to the panel edges", () => {
    setHistogram(histogram())
    const { rerender } = render(<HistogramWidget />)
    const box = () => screen.getByRole("group", { name: "Histogram" })
    expect(box().className).toContain("h-20")
    rerender(<HistogramWidget compact />)
    expect(box().className).toContain("h-12")
    rerender(<HistogramWidget bleed />)
    expect(box().className).toContain("h-32")
    expect(box().className).not.toContain("rounded-md")
  })
})

describe("HistogramWidget drag zones", () => {
  const overlay = () => document.querySelector<HTMLElement>(".cursor-ew-resize")!
  /** Lays the overlay out as 200 px wide and records pointer capture. */
  function layout() {
    const el = overlay()
    el.getBoundingClientRect = () =>
      ({ left: 0, width: 200, top: 0, height: 80, right: 200, bottom: 80, x: 0, y: 0 }) as DOMRect
    const capture = vi.fn()
    el.setPointerCapture = capture
    return { el, capture }
  }
  beforeEach(() => {
    setHistogram(histogram())
    ed().openInEditor("a")
  })

  it("drags the exposure under the pointer and commits one history step on release", () => {
    render(<HistogramWidget />)
    const { el, capture } = layout()
    fireEvent.pointerDown(el, { button: 0, clientX: 100, pointerId: 3 })
    expect(capture).toHaveBeenCalledWith(3)
    expect(ed().interactions).toBe(1)
    fireEvent.pointerMove(el, { clientX: 150 })
    expect(ed().editSettings.exposure).toBeCloseTo(2) // a quarter of the width = a quarter of the 8 EV range
    fireEvent.pointerUp(el)
    expect(ed().interactions).toBe(0)
    expect(useAppStore.getState().catalog.images[0].history.at(-1)?.label).toBe("Exposure")
  })

  it("starts from the zone's current value and keeps it inside the slider's range", () => {
    ed().setAdjustment("blacks", 90)
    render(<HistogramWidget />)
    const { el } = layout()
    fireEvent.pointerDown(el, { button: 0, clientX: 10, pointerId: 1 }) // the Blacks zone
    fireEvent.pointerMove(el, { clientX: 200 })
    expect(ed().editSettings.blacks).toBe(100)
    fireEvent.pointerMove(el, { clientX: -4000 })
    expect(ed().editSettings.blacks).toBe(-100)
  })

  it("makes no history entry for a click that did not move", () => {
    render(<HistogramWidget />)
    const { el } = layout()
    fireEvent.pointerDown(el, { button: 0, clientX: 100, pointerId: 1 })
    fireEvent.pointerMove(el, { clientX: 100 })
    fireEvent.pointerUp(el)
    expect(useAppStore.getState().catalog.images[0].history).toHaveLength(0)
  })

  it("ignores other buttons, and a photo that is not open", () => {
    render(<HistogramWidget />)
    const { el, capture } = layout()
    fireEvent.pointerDown(el, { button: 2, clientX: 100 })
    expect(capture).not.toHaveBeenCalled()
    act(() => useEditorStore.setState({ editingImageId: null }))
    fireEvent.pointerDown(el, { button: 0, clientX: 100 })
    expect(capture).not.toHaveBeenCalled()
    expect(ed().interactions).toBe(0)
  })

  it("cancelling the pointer ends the drag, and losing capture ends the interaction", () => {
    render(<HistogramWidget />)
    const { el } = layout()
    fireEvent.pointerDown(el, { button: 0, clientX: 100, pointerId: 1 })
    fireEvent.pointerMove(el, { clientX: 120 })
    fireEvent.pointerCancel(el)
    expect(ed().interactions).toBe(0)
    expect(useAppStore.getState().catalog.images[0].history.at(-1)?.label).toBe("Exposure")
    fireEvent.pointerDown(el, { button: 0, clientX: 100, pointerId: 1 })
    expect(ed().interactions).toBe(1)
    fireEvent.lostPointerCapture(el)
    expect(ed().interactions).toBe(0)
  })

  it("names only the hovered zone on desktop, and clears it when the pointer leaves", () => {
    render(<HistogramWidget />)
    const { el } = layout()
    fireEvent.pointerMove(el, { clientX: 50 })
    const hover = () => [...document.querySelectorAll("div[aria-hidden='true'] span")].map(s => s.textContent)
    expect(hover()).toEqual(["Shadows"])
    fireEvent.pointerMove(el, { clientX: 190 })
    expect(hover()).toEqual(["Whites"])
    fireEvent.pointerLeave(el)
    expect(hover()).toEqual([])
  })

  it("shows no hover zones on the compact histogram", () => {
    render(<HistogramWidget compact />)
    const { el } = layout()
    fireEvent.pointerMove(el, { clientX: 30 })
    expect(document.querySelectorAll("div[aria-hidden='true'] span")).toHaveLength(0)
  })

  it("treats a zero-width layout as the first zone", () => {
    render(<HistogramWidget />)
    const el = overlay()
    el.getBoundingClientRect = () => ({ left: 0, width: 0 }) as DOMRect
    fireEvent.pointerMove(el, { clientX: 50 })
    expect([...document.querySelectorAll("div[aria-hidden='true'] span")].map(s => s.textContent)).toEqual([
      "Blacks"
    ])
  })
})

describe("HistogramZones", () => {
  const zone = (name: string) => screen.getByRole("slider", { name: `${name} (histogram zone)` })

  it("offers the five tonal zones as sliders showing their current value", () => {
    ed().openInEditor("a")
    ed().setAdjustment("exposure", 1.5)
    render(<HistogramZones />)
    expect(screen.getAllByRole("slider").map(s => s.getAttribute("aria-label"))).toEqual([
      "Blacks (histogram zone)",
      "Shadows (histogram zone)",
      "Exposure (histogram zone)",
      "Highlights (histogram zone)",
      "Whites (histogram zone)"
    ])
    expect(zone("Exposure").getAttribute("aria-valuetext")).toBe("+1.50 EV")
    expect(zone("Blacks").getAttribute("aria-valuetext")).toBe("0")
    expect([
      zone("Exposure").getAttribute("aria-valuemin"),
      zone("Exposure").getAttribute("aria-valuemax")
    ]).toEqual(["-5", "5"])
  })

  it("steps the value with the arrows and commits once, with an announcement, when the key is released", () => {
    ed().openInEditor("a")
    render(<HistogramZones />)
    fireEvent.keyDown(zone("Shadows"), { key: "ArrowRight" })
    fireEvent.keyDown(zone("Shadows"), { key: "ArrowRight", repeat: true })
    fireEvent.keyUp(zone("Shadows"), { key: "ArrowRight" })
    expect(ed().editSettings.shadows).toBe(2)
    const history = useAppStore.getState().catalog.images[0].history
    expect(history.map(h => h.label)).toEqual(["Shadows"])
    expect(announce).toHaveBeenCalledWith("Shadows +2")
  })

  it("jumps to the ends with Home and End, and leaves other keys alone", () => {
    ed().openInEditor("a")
    render(<HistogramZones />)
    fireEvent.keyDown(zone("Whites"), { key: "End" })
    fireEvent.keyUp(zone("Whites"), { key: "End" })
    expect(ed().editSettings.whites).toBe(100)
    expect(fireEvent.keyDown(zone("Whites"), { key: "a" })).toBe(true)
    fireEvent.keyUp(zone("Whites"), { key: "a" })
    expect(useAppStore.getState().catalog.images[0].history).toHaveLength(1)
  })

  it("Escape cancels a key edit in progress and is ignored when idle", () => {
    ed().openInEditor("a")
    render(<HistogramZones />)
    expect(fireEvent.keyDown(zone("Highlights"), { key: "Escape" })).toBe(true)
    fireEvent.keyDown(zone("Highlights"), { key: "ArrowRight" })
    expect(fireEvent.keyDown(zone("Highlights"), { key: "Escape" })).toBe(false)
    expect(ed().editSettings.highlights).toBe(0)
    expect(zone("Highlights").getAttribute("aria-valuenow")).toBe("0")
    expect(useAppStore.getState().catalog.images[0].history).toHaveLength(0)
  })

  it("settles a key edit when focus leaves the zone", () => {
    ed().openInEditor("a")
    render(<HistogramZones />)
    fireEvent.keyDown(zone("Blacks"), { key: "PageUp" })
    fireEvent.blur(zone("Blacks"))
    expect(ed().editSettings.blacks).toBeGreaterThan(0)
    expect(useAppStore.getState().catalog.images[0].history.at(-1)?.label).toBe("Blacks")
  })
})

describe("ExifReadout", () => {
  const readout = () => screen.queryByLabelText("Exposure of the active photo")

  it("shows nothing without a photo", () => {
    resetStore([])
    render(<ExifReadout />)
    expect(readout()).toBeNull()
  })

  it("reads ISO, shutter, aperture and focal length of the photo being edited", () => {
    useAppStore.setState(s => {
      s.catalog.images[0].exif = { iso: 400, shutter: 1 / 250, aperture: 2.8, focalLength: 35 }
    })
    ed().openInEditor("a")
    render(<ExifReadout className="extra" />)
    expect([...readout()!.querySelectorAll("span")].map(s => s.textContent)).toEqual([
      "ISO 400",
      "1/250s",
      "ƒ/2.8",
      "35mm"
    ])
    expect(readout()!.className).toContain("extra")
  })

  it("falls back to the active photo and leaves out what the file does not carry", () => {
    useAppStore.setState(s => {
      s.catalog.images[0].exif = { aperture: 4 }
    })
    useAppStore.getState().catalog.setActiveImage("a")
    render(<ExifReadout />)
    expect(readout()!.textContent).toBe("ƒ/4")
  })

  it("says there is no exposure EXIF when the photo has none", () => {
    useAppStore.getState().catalog.setActiveImage("a")
    render(<ExifReadout />)
    expect(readout()!.textContent).toBe("No exposure EXIF")
  })
})

describe("MobileHistogramOverlay", () => {
  it("shows nothing until there is data, and when the Info switch is off", () => {
    const { container } = render(<MobileHistogramOverlay />)
    expect(container.innerHTML).toBe("")
    act(() => setHistogram(histogram()))
    expect(canvas()).toBeTruthy()
    act(() => useAppStore.getState().ui.setMobileHistogram(false))
    expect(canvas()).toBeNull()
  })

  it("is a silent read-out: hidden from assistive tech and drawn from the live histogram", () => {
    setHistogram(histogram())
    render(<MobileHistogramOverlay />)
    const plate = canvas().parentElement as HTMLElement
    expect(plate.getAttribute("aria-hidden")).toBe("true")
    expect(plate.className).toContain("pointer-events-none")
    expect(drawing.ctx.fill).toHaveBeenCalledTimes(3)
    act(() => observers.fireResize(canvas()))
    expect(drawing.ctx.clearRect).toHaveBeenCalledTimes(2)
  })

  it("stops observing the canvas when it goes away", () => {
    setHistogram(histogram())
    const { unmount } = render(<MobileHistogramOverlay />)
    expect(observers.observerCount()).toBe(1)
    unmount()
    expect(observers.observerCount()).toBe(0)
  })
})
