/** Guided Upright: draw 2-4 lines, flip an axis by clicking, apply the keystone fix from the toolbar. */
import { describe, it, expect, beforeEach, afterEach } from "bun:test"
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react"
import { resetStore } from "@/test/store-test-utils"
import { useAppStore } from "@/app/stores"
import { dismissToast, getSnapshot } from "@/shared/components/ui/services/toast.service"
import { useEditorStore, useGuideUprightStore } from "../../../stores"
import {
  GuideUprightOverlay,
  GuideUprightToolbar
} from "../../../components/viewer/components/GuideUprightOverlay"

const W = 1000
const H = 500

const toasts = () => getSnapshot().map(t => `${t.type}:${t.title}`)

beforeEach(() => {
  getSnapshot().forEach(t => dismissToast(t.id))
  resetStore(["a"])
  useEditorStore.setState(useEditorStore.getInitialState(), true)
  useGuideUprightStore.getState().setSegments([])
  useEditorStore.getState().openInEditor("a")
  useEditorStore.getState().setActiveTool("guided-upright")
})
afterEach(cleanup)

const segments = () => useGuideUprightStore.getState().segments

function overlay() {
  const view = render(<GuideUprightOverlay dispW={W} dispH={H} />)
  const svg = view.container.querySelector("svg") as SVGSVGElement
  svg.getBoundingClientRect = () => ({ left: 0, top: 0, width: W, height: H }) as DOMRect
  const fire = (
    el: Element,
    type: "pointerDown" | "pointerMove" | "pointerUp" | "pointerCancel",
    x: number,
    y: number,
    button = 0
  ) => act(() => void fireEvent[type](el, { clientX: x, clientY: y, button, pointerId: 1 }))
  /** Draws a segment from (x1,y1) to (x2,y2) in pixels. */
  const draw = (x1: number, y1: number, x2: number, y2: number) => {
    fire(svg, "pointerDown", x1, y1)
    fire(svg, "pointerMove", x2, y2)
    fire(svg, "pointerUp", x2, y2)
  }
  return { ...view, svg, fire, draw }
}

describe("GuideUprightOverlay", () => {
  it("draws a line, tags it vertical or horizontal by its angle and keeps it", () => {
    const { draw } = overlay()
    draw(200, 100, 210, 400)
    draw(100, 450, 700, 440)
    expect(segments().map(s => s.axis)).toEqual(["vertical", "horizontal"])
    expect(segments()[0].x1).toBeCloseTo(0.2)
    expect(segments()[0].y2).toBeCloseTo(0.8)
  })

  it("shows the line being drawn while the pointer is down and drops lines that are too short", () => {
    const { svg, fire, container } = overlay()
    fire(svg, "pointerDown", 300, 100)
    fire(svg, "pointerMove", 300, 300)
    expect(container.querySelectorAll("g")).toHaveLength(1)
    fire(svg, "pointerUp", 300, 300)
    expect(segments()).toHaveLength(1)
    fire(svg, "pointerDown", 500, 100)
    fire(svg, "pointerMove", 505, 102)
    fire(svg, "pointerUp", 505, 102)
    expect(segments()).toHaveLength(1)
    expect(container.querySelectorAll("g")).toHaveLength(1)
  })

  it("moving or releasing without a line in progress does nothing", () => {
    const { svg, fire } = overlay()
    fire(svg, "pointerMove", 300, 300)
    fire(svg, "pointerUp", 300, 300)
    expect(segments()).toHaveLength(0)
  })

  it("ignores secondary buttons and keeps at most four lines", () => {
    const { svg, draw, fire } = overlay()
    fire(svg, "pointerDown", 10, 10, 2)
    fire(svg, "pointerUp", 10, 10, 2)
    expect(segments()).toHaveLength(0)
    for (let i = 0; i < 5; i++) draw(100 + i * 100, 50, 100 + i * 100, 450)
    expect(segments()).toHaveLength(4)
  })

  it("clicking a drawn line flips its axis instead of starting another", () => {
    const { draw, svg, fire } = overlay()
    draw(200, 100, 200, 400)
    const hit = svg.querySelector("line[data-line]") as Element
    expect(hit.getAttribute("data-line")).toBe("0")
    fire(hit, "pointerDown", 200, 250)
    expect(segments()).toHaveLength(1)
    expect(segments()[0].axis).toBe("horizontal")
    fire(hit, "pointerDown", 200, 250)
    expect(segments()[0].axis).toBe("vertical")
  })

  it("an unmeasurable overlay still draws from the origin, and cancel finishes the line", () => {
    const { svg, fire } = overlay()
    svg.getBoundingClientRect = () => ({ left: 0, top: 0, width: 0, height: 0 }) as DOMRect
    fire(svg, "pointerDown", 300, 300)
    fire(svg, "pointerCancel", 300, 300)
    expect(segments()).toHaveLength(0)
  })

  it("clears the lines when the tool is left", () => {
    const { draw, unmount } = overlay()
    draw(200, 100, 200, 400)
    expect(segments()).toHaveLength(1)
    unmount()
    expect(segments()).toHaveLength(0)
  })
})

describe("GuideUprightToolbar", () => {
  const seg = (x1: number, y1: number, x2: number, y2: number, axis: "vertical" | "horizontal") => ({
    x1,
    y1,
    x2,
    y2,
    axis
  })

  it("asks for lines first, then counts them; Apply needs two lines on one axis", () => {
    render(<GuideUprightToolbar />)
    expect(screen.getByText("Draw 2–4 lines along vertical or horizontal features")).toBeTruthy()
    expect((screen.getByRole("button", { name: "Reset" }) as HTMLButtonElement).disabled).toBe(true)
    expect((screen.getByRole("button", { name: "Apply" }) as HTMLButtonElement).disabled).toBe(true)
    act(() => useGuideUprightStore.getState().setSegments([seg(0.2, 0.1, 0.2, 0.9, "vertical")]))
    expect(screen.getByText("1 vertical, 0 horizontal")).toBeTruthy()
    expect((screen.getByRole("button", { name: "Apply" }) as HTMLButtonElement).disabled).toBe(true)
    act(() =>
      useGuideUprightStore
        .getState()
        .setSegments([seg(0.2, 0.1, 0.2, 0.9, "vertical"), seg(0.8, 0.1, 0.8, 0.9, "vertical")])
    )
    expect((screen.getByRole("button", { name: "Apply" }) as HTMLButtonElement).disabled).toBe(false)
  })

  it("Reset forgets the lines", () => {
    useGuideUprightStore.getState().setSegments([seg(0.2, 0.1, 0.2, 0.9, "vertical")])
    render(<GuideUprightToolbar />)
    fireEvent.click(screen.getByRole("button", { name: "Reset" }))
    expect(segments()).toHaveLength(0)
  })

  it("Done leaves the tool without applying", () => {
    render(<GuideUprightToolbar />)
    fireEvent.click(screen.getByRole("button", { name: "Done" }))
    expect(useEditorStore.getState().activeTool).toBe("none")
    expect(useEditorStore.getState().editSettings.geometry.upright).not.toBe("guided")
  })

  it("Apply solves the keystone, records one step, clears the lines and leaves the tool", () => {
    // Two leaning verticals that converge upwards.
    useGuideUprightStore
      .getState()
      .setSegments([seg(0.3, 0.9, 0.35, 0.1, "vertical"), seg(0.7, 0.9, 0.65, 0.1, "vertical")])
    render(<GuideUprightToolbar />)
    fireEvent.click(screen.getByRole("button", { name: "Apply" }))
    const geometry = useEditorStore.getState().editSettings.geometry
    expect(geometry.upright).toBe("guided")
    expect(geometry.vertical).not.toBe(0)
    expect(useAppStore.getState().catalog.images[0].history.at(-1)?.label).toBe("Guided Upright")
    expect(segments()).toHaveLength(0)
    expect(useEditorStore.getState().activeTool).toBe("none")
    expect(toasts()).toEqual(["info:Guided upright applied"])
  })

  it("Apply warns when the guides are so extreme the correction is clamped", () => {
    useGuideUprightStore
      .getState()
      .setSegments([seg(0.1, 0.9, 0.9, 0.1, "vertical"), seg(0.9, 0.9, 0.1, 0.1, "vertical")])
    render(<GuideUprightToolbar />)
    fireEvent.click(screen.getByRole("button", { name: "Apply" }))
    expect(useEditorStore.getState().editSettings.geometry.upright).toBe("guided")
    expect(toasts()).toEqual(["warning:Guides were extreme — correction clamped"])
  })
})
