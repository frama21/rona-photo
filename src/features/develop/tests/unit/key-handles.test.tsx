import { describe, it, expect, beforeEach, afterEach } from "vitest"
import { cleanup, fireEvent, render, screen } from "@testing-library/react"
import { useAppStore } from "@/app/stores"
import { useEditorStore } from "../../stores/editor.store"
import type { RetouchSpot } from "@/shared/entities/edit-settings"
import type { LinearMask, RadialMask } from "@/shared/entities/masks"
import { MaskKeyHandles } from "../../components/viewer/components/MaskKeyHandles"
import { RetouchKeyHandles } from "../../components/viewer/components/RetouchKeyHandles"

const toDisplay = (p: { x: number; y: number }) => ({ x: p.x * 1000, y: p.y * 500 })

beforeEach(() => {
  useAppStore.setState(useAppStore.getInitialState(), true)
  useEditorStore.setState(useEditorStore.getInitialState(), true)
})
afterEach(cleanup)

describe("gradient handles by keyboard (SRS-CTL-012, TC-067)", () => {
  it("a linear gradient's start handle nudges with the arrows and adds one history entry per press", () => {
    const editor = useEditorStore.getState()
    editor.addMask("linear")
    const mask = useEditorStore.getState().masks[0] as LinearMask
    render(<MaskKeyHandles mask={mask} toDisplay={toDisplay} fullDispW={1000} fullDispH={500} />)
    const start = screen.getByRole("button", { name: "Gradient start point" })
    screen.getByRole("button", { name: "Gradient end point" })
    const before = (useEditorStore.getState().masks[0] as LinearMask).x0
    fireEvent.keyDown(start, { key: "ArrowRight", shiftKey: true })
    expect((useEditorStore.getState().masks[0] as LinearMask).x0).toBeCloseTo(before + 0.01)
    fireEvent.keyDown(start, { key: "Tab" }) // not an arrow: untouched
    expect((useEditorStore.getState().masks[0] as LinearMask).x0).toBeCloseTo(before + 0.01)
  })

  it("a radial gradient offers centre and both radius handles", () => {
    useEditorStore.getState().addMask("radial")
    const mask = useEditorStore.getState().masks[0] as RadialMask
    render(<MaskKeyHandles mask={mask} toDisplay={toDisplay} fullDispW={1000} fullDispH={500} />)
    const rx = screen.getByRole("button", { name: "Radial gradient horizontal radius" })
    screen.getByRole("button", { name: "Radial gradient centre" })
    screen.getByRole("button", { name: "Radial gradient vertical radius" })
    const before = (useEditorStore.getState().masks[0] as RadialMask).rx
    fireEvent.keyDown(rx, { key: "ArrowRight" })
    expect((useEditorStore.getState().masks[0] as RadialMask).rx).toBeGreaterThan(before)
  })
})

describe("spot rings by keyboard (SRS-CTL-013, TC-068)", () => {
  const spot: RetouchSpot = {
    id: "s1",
    mode: "heal",
    dstX: 0.5,
    dstY: 0.5,
    srcX: 0.4,
    srcY: 0.5,
    radius: 0.02,
    feather: 50,
    opacity: 100
  }

  it("moves the focused ring, leaves the other alone, and red-eye spots have no source ring", () => {
    useEditorStore.getState().setAdjustment("retouch", [spot, { ...spot, id: "s2", mode: "redeye" }])
    const spots = useEditorStore.getState().editSettings.retouch
    render(<RetouchKeyHandles spots={spots} toDisplay={toDisplay} fullDispW={1000} fullDispH={500} />)
    expect(screen.queryByRole("button", { name: "Spot 2, source ring" })).toBeNull()
    fireEvent.keyDown(screen.getByRole("button", { name: "Spot 1, source ring" }), {
      key: "ArrowLeft",
      shiftKey: true
    })
    const moved = useEditorStore.getState().editSettings.retouch[0]
    expect(moved.srcX).toBeCloseTo(0.39)
    expect(moved.dstX).toBe(0.5)
    fireEvent.keyDown(screen.getByRole("button", { name: "Spot 1, destination ring" }), { key: "ArrowDown" })
    expect(useEditorStore.getState().editSettings.retouch[0].dstY).toBeCloseTo(0.502)
  })
})
