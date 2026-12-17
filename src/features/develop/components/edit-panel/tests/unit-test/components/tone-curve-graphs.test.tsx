/** The Curve editor: point graph, parametric graph, mode tabs, reset, phone overlay and mode bar. */
import { afterEach, beforeEach, describe, expect, it, vi } from "bun:test"
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react"
import { createDefaultToneCurve, type CurvePoint } from "@/core/entities/edit-settings"
import { resetStore } from "@/test/store-test-utils"
import { stubGlobal, unstubAllGlobals } from "@/test/globals"
import { useEditorStore } from "@/features/develop/stores"
import { ToneCurveEditor } from "../../../components/curve/ToneCurveEditor"
import { CurveOverlay } from "../../../components/curve/CurveOverlay"
import { CurveModeBar } from "../../../components/curve/CurveModeBar"
import { CurveModeIcon } from "../../../components/curve/CurveModeIcon"

let store: ReturnType<typeof resetStore>
const ed = () => useEditorStore.getState()
const curve = () => ed().editSettings.toneCurve
const labels = () =>
  store
    .getState()
    .catalog.images.find(i => i.id === "a")!
    .history.map(h => h.label)
/** Rendered graph rectangle: 200 x 200 px at the origin, so 1 px is 0.5 % of the graph. */
const SIDE = 200

beforeEach(() => {
  store = resetStore(["a"])
  useEditorStore.setState(useEditorStore.getInitialState(), true)
  ed().openInEditor("a")
  vi.spyOn(Element.prototype, "getBoundingClientRect").mockReturnValue({
    left: 0,
    top: 0,
    width: SIDE,
    height: SIDE,
    right: SIDE,
    bottom: SIDE,
    x: 0,
    y: 0
  } as DOMRect)
  Element.prototype.setPointerCapture = () => {}
  Element.prototype.scrollIntoView = () => {}
})
afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
  unstubAllGlobals()
})

/** Pointer position on the 200 px graph from curve coordinates (x right, y up, both 0..1). */
const pos = (x: number, y: number) => ({ clientX: x * SIDE, clientY: (1 - y) * SIDE })
const graph = () => screen.getByRole("group", { name: /curve$/ })
const points = () => screen.getAllByRole("slider", { name: /^Point \d+ of \d+$/ })
const readout = () => document.querySelector("p")?.textContent

describe("point curve graph", () => {
  it("draws the end points as sliders and shows the hint until a point is chosen", () => {
    render(<ToneCurveEditor />)
    expect(points().map(p => p.getAttribute("aria-label"))).toEqual(["Point 1 of 2", "Point 2 of 2"])
    expect(points()[1].getAttribute("aria-valuetext")).toBe("Input 255, output 255")
    expect(readout()).toBe("Drag to add a point. Press a point twice to remove it.")
  })

  it("pressing empty graph adds a point, dragging moves it and releasing is one undo step", () => {
    render(<ToneCurveEditor />)
    fireEvent.pointerDown(graph(), { button: 0, ...pos(0.5, 0.25) })
    expect(curve().rgb).toEqual([
      [0, 0],
      [0.5, 0.25],
      [1, 1]
    ])
    expect(points()).toHaveLength(3)
    expect(readout()).toBe("Input 128 · Output 64")
    expect(ed().interactions > 0).toBe(true)

    fireEvent.pointerMove(graph(), pos(0.6, 0.4))
    expect(curve().rgb[1]).toEqual([0.6, 0.4])
    expect(labels()).toEqual([])
    fireEvent.pointerUp(graph())
    expect(labels()).toEqual(["Curve RGB"])
    expect(ed().interactions > 0).toBe(false)
  })

  it("moving the pointer without a grabbed point changes nothing", () => {
    render(<ToneCurveEditor />)
    fireEvent.pointerMove(graph(), pos(0.5, 0.5))
    expect(curve().rgb).toEqual(createDefaultToneCurve().rgb)
  })

  it("ignores a press with another button than the main one", () => {
    render(<ToneCurveEditor />)
    fireEvent.pointerDown(graph(), { button: 2, ...pos(0.5, 0.25) })
    expect(curve().rgb).toHaveLength(2)
  })

  it("grabs the nearest existing point instead of adding one and a plain press makes no undo step", () => {
    render(<ToneCurveEditor />)
    fireEvent.pointerDown(graph(), { button: 0, ...pos(0.99, 0.99) })
    expect(curve().rgb).toHaveLength(2)
    expect(document.activeElement?.getAttribute("data-index")).toBe("1")
    fireEvent.pointerUp(graph())
    expect(labels()).toEqual([])
  })

  it("a second press on a middle point within the delay removes it as one undo step", () => {
    render(<ToneCurveEditor />)
    fireEvent.pointerDown(graph(), { button: 0, ...pos(0.5, 0.25) })
    fireEvent.pointerUp(graph())
    fireEvent.pointerDown(graph(), { button: 0, ...pos(0.5, 0.25) })
    expect(curve().rgb).toHaveLength(2)
    expect(labels()).toEqual(["Curve RGB", "Curve RGB"])
    expect(readout()).toBe("Drag to add a point. Press a point twice to remove it.")
  })

  it("a second press on an end point cannot remove it", () => {
    render(<ToneCurveEditor />)
    fireEvent.pointerDown(graph(), { button: 0, ...pos(0, 0) })
    fireEvent.pointerUp(graph())
    fireEvent.pointerDown(graph(), { button: 0, ...pos(0, 0) })
    expect(curve().rgb).toHaveLength(2)
    expect(labels()).toEqual([])
  })

  it("adds nothing when the curve already has its maximum of points", () => {
    const full: CurvePoint[] = Array.from({ length: 16 }, (_, i) => [i / 15, i / 15])
    ed().setAdjustment("toneCurve.rgb", full)
    render(<ToneCurveEditor />)
    // Between two neighbours but out of the 22 px touch target of both.
    fireEvent.pointerDown(graph(), { button: 0, ...pos(0.5 + 1 / 30, 0.1) })
    expect(curve().rgb).toHaveLength(16)
    expect(ed().interactions > 0).toBe(false)
  })

  it("adds nothing at the very end of the graph where no point fits between the ends", () => {
    ed().setAdjustment("toneCurve.rgb", [
      [0, 0],
      [0.3, 0.3],
      [1, 1]
    ])
    vi.spyOn(Element.prototype, "getBoundingClientRect").mockReturnValue({
      left: 0,
      top: 0,
      width: 100000,
      height: 100000
    } as DOMRect)
    render(<ToneCurveEditor />)
    // x past the right end: no point lies beyond it.
    fireEvent.pointerDown(graph(), { button: 0, clientX: 100500, clientY: 50000 })
    expect(curve().rgb).toHaveLength(3)
  })

  it("focusing a point shows its readout", () => {
    render(<ToneCurveEditor />)
    fireEvent.focus(points()[1])
    expect(readout()).toBe("Input 255 · Output 255")
  })

  it("arrows nudge the point by 1 %, Shift by 5 %, and a held key is one undo step on release", () => {
    ed().setAdjustment("toneCurve.rgb", [
      [0, 0],
      [0.5, 0.5],
      [1, 1]
    ])
    render(<ToneCurveEditor />)
    const mid = points()[1]
    fireEvent.keyDown(mid, { key: "ArrowRight" })
    fireEvent.keyDown(mid, { key: "ArrowRight" })
    expect(curve().rgb[1][0]).toBeCloseTo(0.52)
    fireEvent.keyDown(mid, { key: "ArrowLeft", shiftKey: true })
    expect(curve().rgb[1][0]).toBeCloseTo(0.47)
    fireEvent.keyDown(mid, { key: "ArrowUp" })
    expect(curve().rgb[1][1]).toBeCloseTo(0.51)
    fireEvent.keyDown(mid, { key: "ArrowDown", shiftKey: true })
    expect(curve().rgb[1][1]).toBeCloseTo(0.46)
    expect(labels()).toEqual([])
    fireEvent.keyUp(mid, { key: "ArrowDown" })
    expect(labels()).toEqual(["Curve RGB"])
    fireEvent.keyUp(mid, { key: "ArrowDown" })
    expect(labels()).toEqual(["Curve RGB"])
  })

  it("Delete and Backspace remove a middle point, never an end point, and other keys do nothing", () => {
    ed().setAdjustment("toneCurve.rgb", [
      [0, 0],
      [0.3, 0.3],
      [0.6, 0.6],
      [1, 1]
    ])
    render(<ToneCurveEditor />)
    fireEvent.keyDown(points()[0], { key: "Delete" })
    fireEvent.keyDown(points()[1], { key: "a" })
    expect(curve().rgb).toHaveLength(4)
    fireEvent.keyDown(points()[1], { key: "Delete" })
    expect(curve().rgb).toHaveLength(3)
    fireEvent.keyDown(points()[1], { key: "Backspace" })
    expect(curve().rgb).toHaveLength(2)
    fireEvent.keyUp(points()[0], { key: "Backspace" })
    expect(labels()).toEqual(["Curve RGB"])
  })

  it("keeps the other channels' non-straight curves as faint lines behind the shown one", () => {
    const { container, unmount } = render(<ToneCurveEditor />)
    const plain = container.querySelectorAll("svg path").length
    unmount()
    ed().setAdjustment("toneCurve.red", [
      [0, 0.2],
      [1, 1]
    ])
    const again = render(<ToneCurveEditor />)
    expect(again.container.querySelectorAll("svg path")).toHaveLength(plain + 1)
  })

  it("lets go of the interaction when the pointer capture is lost", () => {
    render(<ToneCurveEditor />)
    fireEvent.pointerDown(graph(), { button: 0, ...pos(0.5, 0.25) })
    expect(ed().interactions > 0).toBe(true)
    fireEvent.pointerCancel(graph())
    expect(ed().interactions > 0).toBe(false)
    fireEvent.pointerDown(graph(), { button: 0, ...pos(0.5, 0.75) })
    fireEvent.lostPointerCapture(graph())
    expect(ed().interactions > 0).toBe(false)
  })
})

describe("parametric curve", () => {
  const open = () => {
    render(<ToneCurveEditor />)
    act(() => screen.getByRole("tab", { name: "Parametric" }).focus())
  }
  const region = (name: string) => screen.getByRole("slider", { name })

  it("shows four regions with their values and the three region edges", () => {
    open()
    expect(
      ["Shadows", "Darks", "Lights", "Highlights"].map(n => region(n).getAttribute("aria-valuetext"))
    ).toEqual(["0", "0", "0", "0"])
    expect(screen.getByRole("group", { name: "Region edges" })).toBeInTheDocument()
    expect(readout()).toBe("Drag a region up or down.")
  })

  it("dragging up inside a region lifts it and one undo step is taken on release", () => {
    open()
    const g = graph()
    fireEvent.pointerDown(g, { button: 0, clientX: 30, clientY: 100 })
    expect(readout()).toBe("Shadows 0")
    fireEvent.pointerMove(g, { clientX: 30, clientY: 50 })
    expect(curve().shadows).toBe(50)
    expect(readout()).toBe("Shadows +50")
    fireEvent.pointerUp(g)
    expect(labels()).toEqual(["Curve Shadows +50"])
    expect(readout()).toBe("Drag a region up or down.")
  })

  it("clamps a drag to 100 and ignores non-main buttons and a release without change", () => {
    open()
    const g = graph()
    fireEvent.pointerDown(g, { button: 1, clientX: 130, clientY: 100 })
    fireEvent.pointerMove(g, { clientX: 130, clientY: 0 })
    expect(curve().lights).toBe(0)
    fireEvent.pointerDown(g, { button: 0, clientX: 130, clientY: 100 })
    fireEvent.pointerMove(g, { clientX: 130, clientY: -400 })
    expect(curve().lights).toBe(100)
    fireEvent.pointerUp(g)
    fireEvent.pointerDown(g, { button: 0, clientX: 130, clientY: 100 })
    fireEvent.pointerUp(g)
    expect(labels()).toEqual(["Curve Lights +100"])
  })

  it("names the region under the mouse until it leaves, but not under a finger", () => {
    open()
    const g = graph()
    fireEvent.pointerMove(g, { pointerType: "touch", clientX: 190, clientY: 100 })
    expect(readout()).toBe("Drag a region up or down.")
    fireEvent.pointerMove(g, { pointerType: "mouse", clientX: 190, clientY: 100 })
    expect(readout()).toBe("Highlights 0")
    fireEvent.pointerLeave(g)
    expect(readout()).toBe("Drag a region up or down.")
  })

  it("arrows lift and lower the focused region by 1, Shift by 10, with one undo step per key press", () => {
    open()
    const darks = region("Darks")
    fireEvent.focus(darks)
    expect(readout()).toBe("Darks 0")
    fireEvent.keyDown(darks, { key: "ArrowUp" })
    fireEvent.keyDown(darks, { key: "ArrowRight", shiftKey: true })
    expect(curve().darks).toBe(11)
    fireEvent.keyDown(darks, { key: "ArrowDown" })
    fireEvent.keyDown(darks, { key: "ArrowLeft", shiftKey: true })
    expect(curve().darks).toBe(0)
    fireEvent.keyDown(darks, { key: "Tab" })
    expect(labels()).toEqual([])
    fireEvent.keyUp(darks, { key: "ArrowLeft" })
    expect(labels()).toEqual([])
    fireEvent.keyDown(darks, { key: "ArrowUp" })
    fireEvent.keyUp(darks, { key: "ArrowUp" })
    expect(labels()).toEqual(["Curve Darks +1"])
    fireEvent.blur(darks)
    expect(readout()).toBe("Drag a region up or down.")
  })

  it("the readout of a region follows its value on screen", () => {
    ed().setAdjustment("toneCurve.highlights", -30)
    open()
    expect(region("Highlights").getAttribute("aria-valuetext")).toBe("-30")
  })
})

describe("region edge track", () => {
  const open = () => {
    render(<ToneCurveEditor />)
    act(() => screen.getByRole("tab", { name: "Parametric" }).focus())
  }
  const handle = (name: string) => screen.getByRole("slider", { name })

  it("arrows, Home and End move a handle inside its neighbours, one undo step per key press", () => {
    open()
    const h = handle("Shadow split")
    expect(h.getAttribute("aria-valuemin")).toBe("5")
    expect(h.getAttribute("aria-valuemax")).toBe("45")
    fireEvent.keyDown(h, { key: "ArrowRight" })
    fireEvent.keyDown(h, { key: "ArrowUp", shiftKey: true })
    expect(curve().shadowSplit).toBe(36)
    fireEvent.keyDown(h, { key: "ArrowLeft" })
    fireEvent.keyDown(h, { key: "ArrowDown" })
    expect(curve().shadowSplit).toBe(34)
    fireEvent.keyDown(h, { key: "Tab" })
    expect(labels()).toEqual([])
    fireEvent.keyUp(h, { key: "ArrowDown" })
    expect(labels()).toEqual(["Curve Shadow split"])
    fireEvent.keyDown(h, { key: "End" })
    expect(curve().shadowSplit).toBe(45)
    fireEvent.keyUp(h, { key: "End" })
    fireEvent.keyDown(h, { key: "Home" })
    expect(curve().shadowSplit).toBe(5)
    fireEvent.keyUp(h, { key: "Home" })
    expect(labels()).toEqual(["Curve Shadow split", "Curve Shadow split", "Curve Shadow split"])
  })

  it("pressing the track grabs the nearest handle, dragging moves it and release is one undo step", () => {
    open()
    const track = screen.getByRole("group", { name: "Region edges" })
    fireEvent.pointerDown(track, { button: 0, clientX: 60 })
    expect(curve().shadowSplit).toBe(30)
    expect(document.activeElement).toBe(handle("Shadow split"))
    fireEvent.pointerMove(track, { clientX: 80 })
    expect(curve().shadowSplit).toBe(40)
    fireEvent.pointerUp(track)
    fireEvent.pointerMove(track, { clientX: 120 })
    expect(curve().shadowSplit).toBe(40)
    expect(labels()).toEqual(["Curve Shadow split"])
  })

  it("a key release without a change makes no undo step", () => {
    open()
    fireEvent.keyUp(handle("Midtone split"), { key: "ArrowRight" })
    fireEvent.keyDown(handle("Highlight split"), { key: "End" })
    fireEvent.keyUp(handle("Highlight split"), { key: "End" })
    fireEvent.keyDown(handle("Highlight split"), { key: "End" })
    fireEvent.keyUp(handle("Highlight split"), { key: "End" })
    expect(labels()).toEqual(["Curve Highlight split"])
  })
})

describe("ToneCurveEditor", () => {
  it("scrolls itself into view when opened", () => {
    const scroll = vi.fn()
    Element.prototype.scrollIntoView = scroll
    render(<ToneCurveEditor id="curve" />)
    expect(scroll).toHaveBeenCalledWith({ block: "nearest" })
    expect(document.getElementById("curve")).not.toBeNull()
  })

  it("lists the five modes and switches the graph with the tab", () => {
    render(<ToneCurveEditor />)
    expect(screen.getAllByRole("tab").map(t => t.getAttribute("aria-label"))).toEqual([
      "RGB",
      "Red",
      "Green",
      "Blue",
      "Parametric"
    ])
    expect(screen.getByRole("group", { name: "RGB curve" })).toBeInTheDocument()
    act(() => screen.getByRole("tab", { name: "Blue" }).focus())
    expect(screen.getByRole("group", { name: "Blue curve" })).toBeInTheDocument()
  })

  it("resets only the shown mode, as one undo step, and is disabled while it is at its default", () => {
    ed().setAdjustment("toneCurve.red", [
      [0, 0.2],
      [1, 1]
    ])
    render(<ToneCurveEditor />)
    const reset = screen.getByRole("button", { name: "Reset RGB" })
    expect(reset).toBeDisabled()
    act(() => screen.getByRole("tab", { name: "Red" }).focus())
    const resetRed = screen.getByRole("button", { name: "Reset Red" })
    expect(resetRed).toBeEnabled()
    fireEvent.click(resetRed)
    expect(curve().red).toEqual(createDefaultToneCurve().red)
    expect(labels()).toEqual(["Reset Curve Red"])
    expect(screen.getByRole("button", { name: "Reset Red" })).toBeDisabled()
  })

  it("resets all parametric fields together", () => {
    ed().setAdjustment("toneCurve.shadows", 40)
    ed().setAdjustment("toneCurve.shadowSplit", 30)
    render(<ToneCurveEditor />)
    act(() => screen.getByRole("tab", { name: "Parametric" }).focus())
    fireEvent.click(screen.getByRole("button", { name: "Reset Parametric" }))
    expect(curve().shadows).toBe(0)
    expect(curve().shadowSplit).toBe(25)
    expect(labels()).toEqual(["Reset Curve Parametric"])
  })
})

describe("phone Curve overlay and bar", () => {
  /** A ResizeObserver that reports one fixed box when it starts observing. */
  const stubResize = (w: number, h: number) => {
    const disconnect = vi.fn()
    class RO {
      constructor(private readonly cb: (entries: unknown[]) => void) {}
      observe() {
        this.cb([{ contentRect: { width: w, height: h } }])
      }
      disconnect = disconnect
    }
    stubGlobal("ResizeObserver", RO)
    return disconnect
  }

  it("draws the point graph square over the photo, as large as the free space allows", () => {
    stubResize(300, 200)
    render(<CurveOverlay mode="red" bottom={80} />)
    const g = screen.getByRole("group", { name: "Red curve" })
    // The height less the 24 px kept for the readout is the limit here.
    expect(g.style.width).toBe("176px")
    expect(g.style.height).toBe("176px")
  })

  it("draws the parametric graph with its edge track and keeps room for it under the graph", () => {
    stubResize(300, 200)
    render(<CurveOverlay mode="parametric" bottom={0} />)
    const g = screen.getByRole("group", { name: "Parametric curve" })
    expect(g.style.width).toBe("136px")
    expect(screen.getByRole("group", { name: "Region edges" }).style.width).toBe(g.style.width)
  })

  it("draws nothing while the free space is unknown and stops observing when unmounted", () => {
    const empty = stubResize(0, 0)
    const { unmount, container } = render(<CurveOverlay mode="rgb" bottom={0} />)
    expect(screen.queryByRole("group")).toBeNull()
    expect(container.firstElementChild).not.toBeNull()
    unmount()
    expect(empty).toHaveBeenCalled()
  })

  it("the mode bar marks the shown mode, switches mode, resets it and says Done", () => {
    const onModeChange = vi.fn<(m: string) => void>()
    const onDone = vi.fn<() => void>()
    ed().setAdjustment("toneCurve.green", [
      [0, 0.3],
      [1, 1]
    ])
    const { rerender } = render(<CurveModeBar mode="rgb" onModeChange={onModeChange} onDone={onDone} />)
    const group = screen.getByRole("group", { name: "Curve" })
    expect(group.querySelectorAll("button")).toHaveLength(5)
    expect(screen.getByRole("button", { name: "RGB" })).toHaveAttribute("aria-pressed", "true")
    expect(screen.getByRole("button", { name: "Green" })).toHaveAttribute("aria-pressed", "false")
    expect(screen.getByRole("button", { name: "Reset RGB" })).toBeDisabled()

    fireEvent.click(screen.getByRole("button", { name: "Green" }))
    expect(onModeChange).toHaveBeenCalledWith("green")
    fireEvent.click(screen.getByRole("button", { name: "Done" }))
    expect(onDone).toHaveBeenCalledTimes(1)

    rerender(<CurveModeBar mode="green" onModeChange={onModeChange} onDone={onDone} />)
    fireEvent.click(screen.getByRole("button", { name: "Reset Green" }))
    expect(curve().green).toEqual(createDefaultToneCurve().green)
    expect(labels()).toEqual(["Reset Curve Green"])
  })

  it("a mode icon is a ring with a dot only when chosen, and Parametric is an icon", () => {
    const off = render(<CurveModeIcon mode="red" on={false} size="small" />)
    expect(off.container.querySelectorAll("span span")).toHaveLength(0)
    off.unmount()
    const on = render(<CurveModeIcon mode="red" on size="large" />)
    expect(on.container.querySelectorAll("span span")).toHaveLength(1)
    on.unmount()
    const param = render(<CurveModeIcon mode="parametric" on={false} size="large" />)
    expect(param.container.querySelector("svg")).not.toBeNull()
    expect(param.container.querySelector("span")).toBeNull()
  })
})
