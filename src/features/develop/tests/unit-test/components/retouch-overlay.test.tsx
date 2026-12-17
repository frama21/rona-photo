/** The retouch overlay: placing, dragging and deleting spots, their keyboard twins, and the first-use hint. */
import { afterEach, beforeEach, describe, expect, it, vi } from "bun:test"
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react"
import { mockModule } from "@/test/mock-module"
import { resetStore } from "../../../../../test/store-test-utils"
import type { RetouchSpot } from "@/core/entities/edit-settings"

const announce = vi.fn<(message: string, politeness?: string) => void>()
await mockModule("@/shared/components/a11y", async original => ({ ...original, announce }))

import { useAppStore } from "@/app/stores"
import { useEditorStore } from "../../../stores"
import { RetouchOverlay } from "../../../components/viewer/components/RetouchOverlay"
import { RetouchKeyHandles } from "../../../components/viewer/components/RetouchKeyHandles"
import { RetouchHint } from "../../../components/viewer/components/RetouchHint"

const ed = () => useEditorStore.getState()
const spots = () => ed().editSettings.retouch
const history = () =>
  useAppStore
    .getState()
    .catalog.images.find(i => i.id === "a")!
    .history.map(h => h.label)

const spot = (id: string, over: Partial<RetouchSpot> = {}): RetouchSpot => ({
  id,
  mode: "heal",
  srcX: 0.3,
  srcY: 0.4,
  dstX: 0.6,
  dstY: 0.4,
  radius: 0.05,
  feather: 50,
  opacity: 100,
  ...over
})

// A 1000 x 500 photo on screen, the svg at the page origin.
const toImage = (x: number, y: number) => ({ x: x / 1000, y: y / 500 })
const toDisplay = (p: { x: number; y: number }) => ({ x: p.x * 1000, y: p.y * 500 })

function mountOverlay(over: Partial<React.ComponentProps<typeof RetouchOverlay>> = {}) {
  const view = render(
    <RetouchOverlay
      dispW={1000}
      dispH={500}
      fullDispW={1000}
      fullDispH={500}
      toImage={toImage}
      toDisplay={toDisplay}
      {...over}
    />
  )
  const svg = view.container.querySelector("svg")!
  svg.getBoundingClientRect = () => ({ left: 0, top: 0, width: 1000, height: 500 }) as DOMRect
  const capture = vi.fn()
  ;(svg as unknown as { setPointerCapture: unknown }).setPointerCapture = capture
  return { ...view, svg, capture }
}
const down = (el: Element, x: number, y: number, init: PointerEventInit = {}) =>
  fireEvent.pointerDown(el, { clientX: x, clientY: y, button: 0, pointerId: 1, ...init })
const move = (el: Element, x: number, y: number) =>
  fireEvent.pointerMove(el, { clientX: x, clientY: y, pointerId: 1 })

beforeEach(() => {
  vi.clearAllMocks()
  resetStore(["a"])
  useEditorStore.setState(useEditorStore.getInitialState(), true)
  ed().openInEditor("a")
})
afterEach(cleanup)

describe("RetouchOverlay: placing spots", () => {
  it("a click places a heal spot at the pointer with its source beside it, sized by the brush, and captures the pointer", () => {
    ed().setActiveTool("heal")
    const { svg, capture } = mountOverlay()
    down(svg, 500, 250)
    expect(spots()).toHaveLength(1)
    const s = spots()[0]
    expect([s.mode, s.dstX, s.dstY]).toEqual(["heal", 0.5, 0.5])
    expect(s.srcX).toBeCloseTo(0.46)
    expect(s.srcY).toBe(0.5)
    expect(s.radius).toBeCloseTo(ed().brushSettings.size / 2 / 1000)
    expect([s.feather, s.opacity]).toEqual([ed().brushSettings.feather, 100])
    expect(capture).toHaveBeenCalledWith(1)
    expect(svg.querySelectorAll("circle")).toHaveLength(2)
    expect(svg.querySelectorAll("line")).toHaveLength(1)
  })

  it("keeps a source that would fall off the left edge inside the photo", () => {
    ed().setActiveTool("clone")
    const { svg } = mountOverlay()
    down(svg, 10, 250)
    expect(spots()[0].mode).toBe("clone")
    expect(spots()[0].srcX).toBe(0)
  })

  it("red eye has one ring, no source line, and its source follows the destination", () => {
    ed().setActiveTool("redeye")
    const { svg } = mountOverlay()
    down(svg, 400, 100)
    const s = spots()[0]
    expect(s.mode).toBe("redeye")
    expect([s.srcX, s.srcY]).toEqual([s.dstX, s.dstY])
    expect(svg.querySelectorAll("circle")).toHaveLength(1)
    expect(svg.querySelectorAll("line")).toHaveLength(0)
  })

  it("falls back to a default radius while the photo has no display size", () => {
    ed().setActiveTool("heal")
    const { svg } = mountOverlay({ fullDispW: 0 })
    down(svg, 500, 250)
    expect(spots()[0].radius).toBe(0.02)
  })

  it("uses the heal mode for any other tool, and ignores buttons other than the primary one", () => {
    ed().setActiveTool("none")
    const { svg, capture } = mountOverlay()
    down(svg, 500, 250, { button: 2 })
    expect(spots()).toHaveLength(0)
    expect(capture).not.toHaveBeenCalled()
    down(svg, 500, 250)
    expect(spots()[0].mode).toBe("heal")
  })

  it("measures the pointer from the overlay's own corner when looking for a ring to grab", () => {
    ed().setAdjustment("retouch", [spot("s1", { dstX: 0.5, dstY: 0.5 })])
    const { svg } = mountOverlay()
    svg.getBoundingClientRect = () => ({ left: 100, top: 50, width: 1000, height: 500 }) as DOMRect
    down(svg, 600, 300) // (500, 250) in the overlay: on the ring
    expect(spots()).toHaveLength(1)
    move(svg, 800, 300)
    expect(spots()[0].dstX).toBe(0.8)
  })
})

describe("RetouchOverlay: dragging", () => {
  it("dragging a new spot moves its destination, and releasing records one undo step", () => {
    ed().setActiveTool("heal")
    const { svg } = mountOverlay()
    down(svg, 500, 250)
    move(svg, 600, 300)
    expect([spots()[0].dstX, spots()[0].dstY]).toEqual([0.6, 0.6])
    expect(history()).toEqual([])
    fireEvent.pointerUp(svg)
    expect(history()).toEqual(["Heal spot"])
    move(svg, 100, 100)
    expect(spots()[0].dstX).toBe(0.6)
  })

  it("grabs the destination ring of an existing spot, and the source ring by its dashed circle", () => {
    ed().setAdjustment("retouch", [spot("s1")])
    const { svg } = mountOverlay()
    down(svg, 600, 200) // destination at (600, 200)
    move(svg, 700, 250)
    expect([spots()[0].dstX, spots()[0].dstY]).toEqual([0.7, 0.5])
    expect([spots()[0].srcX, spots()[0].srcY]).toEqual([0.3, 0.4])
    fireEvent.pointerUp(svg)

    down(svg, 300, 200) // source at (300, 200)
    move(svg, 200, 100)
    expect([spots()[0].srcX, spots()[0].srcY]).toEqual([0.2, 0.2])
    expect([spots()[0].dstX, spots()[0].dstY]).toEqual([0.7, 0.5])
    fireEvent.pointerCancel(svg)
    expect(history()).toEqual(["Heal spot", "Heal spot"])
  })

  it("labels the undo step by the spot's kind", () => {
    ed().setAdjustment("retouch", [spot("c", { mode: "clone" })])
    const { svg } = mountOverlay()
    down(svg, 600, 200)
    fireEvent.pointerUp(svg)
    expect(history()).toEqual(["Clone spot"])
  })

  it("keeps the dragged ring inside the photo", () => {
    ed().setAdjustment("retouch", [spot("s1")])
    const { svg } = mountOverlay()
    down(svg, 600, 200)
    move(svg, 5000, -300)
    expect([spots()[0].dstX, spots()[0].dstY]).toEqual([1, 0])
  })

  it("grabs the topmost spot where rings overlap, and leaves other spots where they are", () => {
    ed().setAdjustment("retouch", [spot("under"), spot("over")])
    const { svg } = mountOverlay()
    down(svg, 600, 200)
    move(svg, 650, 200)
    expect(spots().map(s => s.dstX)).toEqual([0.6, 0.65])
  })

  it("does not grab the missing source of a red eye spot: a click there places a new spot", () => {
    ed().setActiveTool("redeye")
    ed().setAdjustment("retouch", [spot("r", { mode: "redeye", srcX: 0.1, srcY: 0.1 })])
    const { svg } = mountOverlay()
    down(svg, 100, 50)
    expect(spots()).toHaveLength(2)
  })

  it("a move or a release without a grabbed ring does nothing", () => {
    ed().setAdjustment("retouch", [spot("s1")])
    const { svg } = mountOverlay()
    move(svg, 10, 10)
    fireEvent.pointerUp(svg)
    expect(spots()[0].dstX).toBe(0.6)
    expect(history()).toEqual([])
  })
})

describe("RetouchOverlay: deleting", () => {
  it("Alt+click on a ring removes the spot and records it", () => {
    ed().setAdjustment("retouch", [spot("keep", { dstX: 0.1, dstY: 0.1, srcX: 0.2, srcY: 0.1 }), spot("gone")])
    const { svg, capture } = mountOverlay()
    down(svg, 600, 200, { altKey: true })
    expect(spots().map(s => s.id)).toEqual(["keep"])
    expect(history()).toEqual(["Delete spot"])
    expect(capture).not.toHaveBeenCalled()
  })

  it("Alt+click on empty photo places a spot as usual", () => {
    const { svg } = mountOverlay()
    down(svg, 900, 450, { altKey: true })
    expect(spots()).toHaveLength(1)
  })
})

describe("RetouchKeyHandles", () => {
  const mountHandles = (list: RetouchSpot[]) =>
    render(<RetouchKeyHandles spots={list} toDisplay={toDisplay} fullDispW={1000} fullDispH={500} />)

  it("puts a focusable button on each ring, numbered, and none for the source of a red eye spot", () => {
    mountHandles([spot("a"), spot("b", { mode: "redeye" })])
    expect(screen.getAllByRole("button").map(b => b.getAttribute("aria-label"))).toEqual([
      "Spot 1, destination ring",
      "Spot 1, source ring",
      "Spot 2, destination ring"
    ])
    expect(screen.getByRole("button", { name: "Spot 1, source ring" }).style.left).toBe("300px")
  })

  it("an arrow key nudges the ring by a display pixel (ten with Shift), announces it, and keeps the key from the page", () => {
    ed().setAdjustment("retouch", [spot("a", { dstX: 0.5, dstY: 0.5 })])
    mountHandles(spots())
    const ring = screen.getByRole("button", { name: "Spot 1, destination ring" })
    const keyDown = fireEvent.keyDown(ring, { key: "ArrowRight" })
    expect(keyDown).toBe(false) // preventDefault was called
    expect(spots()[0].dstX).toBeCloseTo(0.501)
    expect(announce).toHaveBeenLastCalledWith("Spot 1 destination 50.1%, 50.0%")
    fireEvent.keyDown(ring, { key: "ArrowDown", shiftKey: true })
    expect(spots()[0].dstY).toBeCloseTo(0.52)
  })

  it("nudging the source ring moves the source and says so", () => {
    ed().setAdjustment("retouch", [spot("a")])
    mountHandles(spots())
    fireEvent.keyDown(screen.getByRole("button", { name: "Spot 1, source ring" }), { key: "ArrowLeft" })
    expect(spots()[0].srcX).toBeCloseTo(0.299)
    expect(spots()[0].dstX).toBe(0.6)
    expect(announce).toHaveBeenLastCalledWith("Spot 1 source 29.9%, 40.0%")
  })

  it("other keys pass through untouched", () => {
    ed().setAdjustment("retouch", [spot("a")])
    mountHandles(spots())
    const ring = screen.getByRole("button", { name: "Spot 1, destination ring" })
    expect(fireEvent.keyDown(ring, { key: "a" })).toBe(true)
    expect(spots()[0].dstX).toBe(0.6)
    expect(announce).not.toHaveBeenCalled()
  })

  it("ignores a ring whose spot is gone", () => {
    mountHandles([spot("ghost")])
    fireEvent.keyDown(screen.getByRole("button", { name: "Spot 1, destination ring" }), { key: "ArrowRight" })
    expect(announce).not.toHaveBeenCalled()
  })

  it("records one undo step, labelled by the spot's kind, when the arrow is released", () => {
    ed().setAdjustment("retouch", [spot("a", { mode: "clone" })])
    mountHandles(spots())
    const ring = screen.getByRole("button", { name: "Spot 1, destination ring" })
    fireEvent.keyUp(ring, { key: "ArrowRight" })
    expect(history()).toEqual([])
    fireEvent.keyDown(ring, { key: "ArrowRight" })
    fireEvent.keyDown(ring, { key: "ArrowRight" })
    fireEvent.keyUp(ring, { key: "Shift" })
    expect(history()).toEqual([])
    fireEvent.keyUp(ring, { key: "ArrowRight" })
    fireEvent.keyUp(ring, { key: "ArrowRight" })
    expect(history()).toEqual(["Clone spot"])
  })

  it("is mounted with the overlay, one button per ring", () => {
    ed().setAdjustment("retouch", [spot("a")])
    mountOverlay()
    expect(screen.getAllByRole("button")).toHaveLength(2)
  })
})

describe("RetouchHint", () => {
  it("tells what to tap while a healing tool is armed and nothing is placed", () => {
    ed().setActiveTool("heal")
    render(<RetouchHint />)
    expect(screen.getByRole("status").textContent).toBe("Tap what you want to remove")
  })

  it("has its own line for red eye", () => {
    ed().setActiveTool("redeye")
    render(<RetouchHint />)
    expect(screen.getByRole("status").textContent).toBe("Tap each red eye")
  })

  it("is not shown for other tools, and goes away with the first spot", () => {
    ed().setActiveTool("crop")
    const { container } = render(<RetouchHint />)
    expect(container.textContent).toBe("")
    act(() => ed().setActiveTool("clone"))
    expect(screen.getByRole("status")).toBeInTheDocument()
    act(() => ed().setAdjustment("retouch", [spot("a")]))
    expect(container.textContent).toBe("")
  })
})
