/** Brush, linear and radial gizmos on the viewer: pointer drags edit the active mask and land as one history step. */
import { describe, it, expect, beforeEach, afterEach } from "bun:test"
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react"
import { resetStore } from "@/test/store-test-utils"
import { useAppStore } from "@/app/stores"
import type { BrushMask, LinearMask, RadialMask } from "@/core/entities/masks"
import { useEditorStore } from "../../../stores"
import { MaskGizmos } from "../../../components/viewer/components/MaskGizmos"
import { MaskKeyHandles } from "../../../components/viewer/components/MaskKeyHandles"
import { LinearGizmo } from "../../../components/viewer/components/LinearGizmo"
import { RadialGizmo } from "../../../components/viewer/components/RadialGizmo"
import { BrushLayer } from "../../../components/viewer/components/BrushLayer"

const W = 1000
const H = 500
const toImage = (x: number, y: number) => ({ x: x / W, y: y / H })
const toDisplay = (p: { x: number; y: number }) => ({ x: p.x * W, y: p.y * H })

beforeEach(() => {
  resetStore(["a"])
  useEditorStore.setState(useEditorStore.getInitialState(), true)
  useEditorStore.getState().openInEditor("a")
})
afterEach(cleanup)

const editor = () => useEditorStore.getState()
const labels = () => useAppStore.getState().catalog.images[0].history.map(h => h.label)
const mask = <T extends { id: string }>() => editor().masks[0] as unknown as T

function gizmos(over: { fullDispW?: number } = {}) {
  const view = render(
    <MaskGizmos
      dispW={W}
      dispH={H}
      fullDispW={over.fullDispW ?? W}
      fullDispH={H}
      toImage={toImage}
      toDisplay={toDisplay}
    />
  )
  const svg = view.container.querySelector("svg") as SVGSVGElement
  const at = (type: "pointerDown" | "pointerMove" | "pointerUp", x: number, y: number, button = 0) =>
    act(() => void fireEvent[type](svg, { clientX: x, clientY: y, button, pointerId: 1 }))
  return { ...view, svg, at }
}

describe("MaskGizmos without a mask tool", () => {
  it("does not take the pointer and ignores presses", () => {
    const { svg, at } = gizmos()
    expect(svg.style.pointerEvents).toBe("none")
    at("pointerDown", 10, 10)
    expect(editor().masks).toHaveLength(0)
    expect(editor().interactions).toBe(0)
  })

  it("ignores a press with another button than the primary one", () => {
    editor().setActiveTool("radial")
    const { at } = gizmos()
    at("pointerDown", 10, 10, 2)
    expect(editor().masks).toHaveLength(0)
  })
})

describe("brush", () => {
  it("creates a brush mask on the first stroke and commits one undo step with the points that moved 4 px or more", () => {
    editor().setActiveTool("brush")
    const { at, container } = gizmos()
    at("pointerDown", 100, 100)
    expect(editor().interactions).toBe(0) // a stroke changes nothing on screen until it lands
    expect(container.querySelector("polyline")?.getAttribute("points")).toBe("100,100")
    at("pointerMove", 120, 100)
    at("pointerMove", 121, 101) // under 4 px from the last point: dropped
    at("pointerMove", 160, 140)
    expect(container.querySelector("polyline")?.getAttribute("points")).toBe("100,100 120,100 160,140")
    at("pointerUp", 160, 140)
    const brush = mask<BrushMask>()
    expect(brush.kind).toBe("brush")
    expect(brush.strokes).toHaveLength(1)
    expect(brush.strokes[0].points).toHaveLength(3)
    expect(brush.strokes[0].size).toBeCloseTo(80 / W)
    expect(brush.strokes[0].erase).toBe(false)
    expect(labels().at(-1)).toBe("Brush stroke")
    expect(container.querySelector("polyline")).toBeNull() // the live trail is gone
  })

  it("still tracks the stroke when the pointer cannot be captured", () => {
    editor().setActiveTool("brush")
    const { at, svg } = gizmos()
    svg.setPointerCapture = () => {
      throw new Error("InvalidPointerId")
    }
    at("pointerDown", 10, 10)
    at("pointerMove", 60, 60)
    at("pointerUp", 60, 60)
    expect(mask<BrushMask>().strokes[0].points).toHaveLength(2)
  })

  it("falls back to a default stroke size when the full image has no display width", () => {
    editor().setActiveTool("brush")
    const { at } = gizmos({ fullDispW: 0 })
    at("pointerDown", 10, 10)
    at("pointerUp", 10, 10)
    expect(mask<BrushMask>().strokes[0].size).toBe(0.05)
  })

  it("does not store the stroke when another mask became active meanwhile", () => {
    editor().setActiveTool("brush")
    const { at } = gizmos()
    at("pointerDown", 10, 10)
    act(() => editor().addMask("linear"))
    at("pointerUp", 10, 10)
    expect((editor().masks[0] as BrushMask).strokes).toHaveLength(0)
  })

  it("shows the two-ring cursor while the pointer is over the canvas and removes it on leave", () => {
    editor().setActiveTool("brush")
    const { at, svg, container } = gizmos()
    expect(container.querySelectorAll("circle")).toHaveLength(0)
    at("pointerMove", 200, 200)
    const rings = container.querySelectorAll("circle")
    expect(rings).toHaveLength(2)
    expect(rings[0].getAttribute("cx")).toBe("200")
    expect(rings[0].getAttribute("r")).toBe("40") // size 80
    expect(svg.className.baseVal ?? svg.getAttribute("class")).toContain("cursor-none")
    act(() => void fireEvent.pointerLeave(svg))
    expect(container.querySelectorAll("circle")).toHaveLength(0)
  })

  it("an eraser trail previews in a neutral colour and records erase strokes", () => {
    editor().setBrushSettings({ erase: true })
    editor().setActiveTool("brush")
    const { at, container } = gizmos()
    at("pointerDown", 50, 50)
    expect(container.querySelector("polyline")?.getAttribute("stroke")).toBe("currentColor")
    at("pointerUp", 50, 50)
    expect(mask<BrushMask>().strokes[0].erase).toBe(true)
  })
})

describe("BrushLayer", () => {
  const brush = { size: 40, feather: 0, flow: 1, erase: false }
  const layer = (props: Partial<Parameters<typeof BrushLayer>[0]>) =>
    render(
      <svg>
        <BrushLayer
          brush={brush}
          livePoints={null}
          cursor={null}
          dispW={W}
          dispH={H}
          toDisplay={toDisplay}
          filterId="f"
          {...props}
        />
      </svg>
    ).container

  it("draws nothing without a trail or a cursor", () => {
    const c = layer({})
    expect(c.querySelector("polyline, circle")).toBeNull()
    const empty = layer({ livePoints: [] })
    expect(empty.querySelector("polyline")).toBeNull()
  })

  it("floors the trail opacity for a near-zero flow and uses a red paint colour", () => {
    const c = layer({ livePoints: [{ x: 0.1, y: 0.2 }] })
    const line = c.querySelector("polyline") as SVGPolylineElement
    expect(line.getAttribute("points")).toBe("100,100")
    expect(line.getAttribute("stroke")).toBe("rgb(255, 38, 38)")
    expect(Number(line.getAttribute("stroke-opacity"))).toBeCloseTo(0.08 * 0.7)
    expect(line.getAttribute("filter")).toBe("url(#f)")
  })

  it("the inner ring of a hard brush is nearly as big as the outer one", () => {
    const c = layer({ cursor: { x: 5, y: 6 } })
    const [outer, inner] = Array.from(c.querySelectorAll("circle"))
    expect(outer.getAttribute("r")).toBe("20")
    expect(Number(inner.getAttribute("r"))).toBeCloseTo(18)
  })
})

describe("linear gradient", () => {
  it("a press creates the gradient, dragging sets its end and one history step is recorded", () => {
    editor().setActiveTool("linear")
    const { at, container } = gizmos()
    at("pointerDown", 200, 100)
    expect(editor().interactions).toBe(1)
    at("pointerMove", 600, 300)
    at("pointerUp", 600, 300)
    expect(editor().interactions).toBe(0)
    const m = mask<LinearMask>()
    expect([m.x0, m.y0, m.x1, m.y1]).toEqual([0.2, 0.2, 0.6, 0.6])
    expect(labels().at(-1)).toBe("Linear gradient")
    expect(container.querySelectorAll("line")).toHaveLength(3) // the two dashed bounds and the axis
  })

  it("grabs the start and end handles of the active gradient and moves them", () => {
    editor().addMask("linear")
    editor().updateMask(mask<LinearMask>().id, { x0: 0.2, y0: 0.2, x1: 0.6, y1: 0.6 })
    const { at } = gizmos()
    at("pointerDown", 205, 100)
    at("pointerMove", 100, 50)
    at("pointerUp", 100, 50)
    expect(mask<LinearMask>().x0).toBeCloseTo(0.1)
    expect(mask<LinearMask>().y0).toBeCloseTo(0.1)
    at("pointerDown", 600, 300)
    at("pointerMove", 800, 400)
    at("pointerUp", 800, 400)
    expect(mask<LinearMask>().x1).toBeCloseTo(0.8)
    expect(mask<LinearMask>().y1).toBeCloseTo(0.8)
  })

  it("grabbing a handle without moving it records no history step", () => {
    editor().addMask("linear")
    editor().updateMask(mask<LinearMask>().id, { x0: 0.2, y0: 0.2, x1: 0.6, y1: 0.6 })
    const { at } = gizmos()
    const before = labels().length
    at("pointerDown", 200, 100)
    at("pointerUp", 200, 100)
    expect(labels()).toHaveLength(before)
  })

  it("LinearGizmo draws only the axis and handles for a zero-length gradient", () => {
    const m = { x0: 0.5, y0: 0.5, x1: 0.5, y1: 0.5 } as LinearMask
    const { container } = render(
      <svg>
        <LinearGizmo mask={m} toDisplay={toDisplay} />
      </svg>
    )
    expect(container.querySelectorAll("line")).toHaveLength(1)
    expect(container.querySelectorAll("circle")).toHaveLength(2)
  })
})

describe("radial gradient", () => {
  function radial() {
    editor().addMask("radial")
    editor().updateMask(mask<RadialMask>().id, { cx: 0.5, cy: 0.5, rx: 0.2, ry: 0.2, angle: 0 })
  }

  it("a press creates the gradient and dragging sizes both radii", () => {
    editor().setActiveTool("radial")
    const { at } = gizmos()
    at("pointerDown", 500, 250)
    at("pointerMove", 600, 300)
    at("pointerUp", 600, 300)
    const m = mask<RadialMask>()
    expect([m.cx, m.cy]).toEqual([0.5, 0.5])
    expect(m.rx).toBeCloseTo(0.1)
    expect(m.ry).toBeCloseTo(0.1)
    expect(labels().at(-1)).toBe("Radial gradient")
  })

  it("the radius handles resize one axis each", () => {
    radial()
    const { at } = gizmos()
    at("pointerDown", 700, 250) // rx handle
    at("pointerMove", 800, 250)
    at("pointerUp", 800, 250)
    expect(mask<RadialMask>().rx).toBeCloseTo(0.3)
    expect(mask<RadialMask>().ry).toBeCloseTo(0.2)
    at("pointerDown", 500, 350) // ry handle
    at("pointerMove", 500, 450)
    at("pointerUp", 500, 450)
    expect(mask<RadialMask>().ry).toBeCloseTo(0.4)
    expect(mask<RadialMask>().rx).toBeCloseTo(0.3)
  })

  it("dragging inside the ellipse moves its centre", () => {
    radial()
    const { at } = gizmos()
    at("pointerDown", 550, 250)
    at("pointerMove", 400, 200)
    at("pointerUp", 400, 200)
    expect(mask<RadialMask>().cx).toBeCloseTo(0.4)
    expect(mask<RadialMask>().cy).toBeCloseTo(0.4)
  })

  it("the rotate handle turns the ellipse with a live angle badge that goes away on release", () => {
    radial()
    const { at, container } = gizmos()
    at("pointerDown", 500, 128) // rotate handle, 22 px above the top
    at("pointerMove", 700, 250) // pointing right: +90°
    expect(mask<RadialMask>().angle).toBeCloseTo(90)
    expect(screen.getByText("+90°")).toBeTruthy()
    expect(container.querySelector("g[transform]")?.getAttribute("transform")).toContain("rotate(90")
    // The handle is filled while it is being dragged.
    expect(container.querySelector("circle.cursor-grab")?.getAttribute("fill")).toBe("currentColor")
    at("pointerUp", 700, 250)
    expect(screen.queryByText("+90°")).toBeNull()
  })

  it("double-clicking the rotate handle resets the angle to zero as one step", () => {
    radial()
    editor().updateMask(mask<RadialMask>().id, { angle: 30 })
    const { container } = gizmos()
    const handle = container.querySelector("circle.cursor-grab") as Element
    expect(handle.getAttribute("fill")).toBe("none")
    act(() => void fireEvent.doubleClick(handle))
    expect(mask<RadialMask>().angle).toBe(0)
    expect(labels().at(-1)).toBe("Mask Angle 0°")
  })

  it("an active gradient also gets keyboard handles", () => {
    radial()
    gizmos()
    expect(screen.getByRole("button", { name: "Radial gradient centre" })).toBeTruthy()
  })

  it("RadialGizmo of an unrotated ellipse has no rotate transform", () => {
    const m = { id: "x", cx: 0.5, cy: 0.5, rx: 0.1, ry: 0.1, angle: 0 } as RadialMask
    const { container } = render(
      <svg>
        <RadialGizmo mask={m} toDisplay={toDisplay} fullDispW={W} fullDispH={H} rotating={false} />
      </svg>
    )
    expect(container.querySelector("g")?.getAttribute("transform")).toBeNull()
  })
})

describe("MaskKeyHandles", () => {
  it("records one history step when the arrow key is released after nudging, none for other keys", () => {
    editor().addMask("linear")
    const m = mask<LinearMask>()
    render(<MaskKeyHandles mask={m} toDisplay={toDisplay} fullDispW={W} fullDispH={H} />)
    const start = screen.getByRole("button", { name: "Gradient start point" })
    const before = labels().length
    fireEvent.keyUp(start, { key: "ArrowRight" }) // nothing was nudged yet
    expect(labels()).toHaveLength(before)
    fireEvent.keyDown(start, { key: "ArrowRight" })
    fireEvent.keyUp(start, { key: "Shift" })
    expect(labels()).toHaveLength(before)
    fireEvent.keyUp(start, { key: "ArrowRight" })
    expect(labels().at(-1)).toBe("Linear gradient")
    fireEvent.keyUp(start, { key: "ArrowRight" }) // only once per nudge
    expect(labels()).toHaveLength(before + 1)
  })

  it("a radial gradient's nudge is labelled as radial", () => {
    editor().addMask("radial")
    render(<MaskKeyHandles mask={mask<RadialMask>()} toDisplay={toDisplay} fullDispW={W} fullDispH={H} />)
    const c = screen.getByRole("button", { name: "Radial gradient centre" })
    fireEvent.keyDown(c, { key: "ArrowDown" })
    fireEvent.keyUp(c, { key: "ArrowDown" })
    expect(labels().at(-1)).toBe("Radial gradient")
  })
})
