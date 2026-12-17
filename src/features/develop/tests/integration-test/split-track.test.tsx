/** Parametric curve region edges (DS GraphEditor `cs-tone-split`): a double click or tap on a handle resets it. */
import { afterEach, beforeEach, describe, expect, it, vi } from "bun:test"
import { cleanup, fireEvent, render, screen } from "@testing-library/react"
import { useAppStore } from "@/app/stores"
import { useEditorStore } from "../../stores"
import { SplitTrack } from "../../components/edit-panel/components/curve/SplitTrack"

const curve = () => useEditorStore.getState().editSettings.toneCurve

beforeEach(() => {
  useAppStore.setState(useAppStore.getInitialState(), true)
  useEditorStore.setState(useEditorStore.getInitialState(), true)
  // jsdom has no layout or pointer capture: a 100 px track maps 1 px to 1 %.
  vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockReturnValue({ left: 0, width: 100 } as DOMRect)
  HTMLElement.prototype.setPointerCapture = () => {}
})
afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
})

describe("SplitTrack", () => {
  it("a second press on the same handle within the double-tap delay puts it back at its default", () => {
    useEditorStore.getState().setAdjustment("toneCurve.shadowSplit", 40)
    render(<SplitTrack curve={curve()} />)
    const handle = screen.getByRole("slider", { name: "Shadow split" })
    fireEvent.pointerDown(handle, { button: 0, clientX: 40 })
    fireEvent.pointerUp(handle)
    expect(curve().shadowSplit).toBe(40)
    fireEvent.pointerDown(handle, { button: 0, clientX: 40 })
    fireEvent.pointerUp(handle)
    expect(curve().shadowSplit).toBe(25)
  })

  it("one press on the track still moves the nearest handle there", () => {
    render(<SplitTrack curve={curve()} />)
    fireEvent.pointerDown(screen.getByRole("group"), { button: 0, clientX: 60 })
    expect(curve().midtoneSplit).toBe(60)
  })
})
