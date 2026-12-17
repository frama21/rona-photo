/** ColorWheel keyboard, cancel and numeric equivalents (SRS-CTL-004, WCAG 2.5.7). */
import { describe, it, expect, vi, afterEach, beforeEach } from "bun:test"
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react"
import { useState } from "react"
import { ColorWheel } from "../../../components/edit-panel/components/ColorWheel"
import type { ColorWheelValue } from "@/features/develop/components/edit-panel/types/color-wheel.types"

beforeEach(() => {
  vi.useFakeTimers()
  vi.spyOn(window, "requestAnimationFrame").mockImplementation(
    cb => setTimeout(() => cb(0), 16) as unknown as number
  )
  vi.spyOn(window, "cancelAnimationFrame").mockImplementation(id => clearTimeout(id))
})
afterEach(() => {
  cleanup()
  vi.useRealTimers()
  vi.restoreAllMocks()
})
const frame = () => act(() => void vi.advanceTimersByTime(20))

function Harness({ onCommit }: { onCommit: () => void }) {
  const [v, setV] = useState<ColorWheelValue>({ hue: 100, sat: 50, lum: 0 })
  return <ColorWheel label="Shadows" value={v} onChange={setV} onCommit={onCommit} />
}
const wheel = () => screen.getByRole("slider", { name: "Shadows hue and saturation" })

describe("ColorWheel", () => {
  it("arrow keys step by 1 (Shift 10) and a run of presses makes ONE commit on release", () => {
    const onCommit = vi.fn()
    render(<Harness onCommit={onCommit} />)
    fireEvent.keyDown(wheel(), { key: "ArrowRight" })
    fireEvent.keyDown(wheel(), { key: "ArrowRight", repeat: true })
    fireEvent.keyDown(wheel(), { key: "ArrowRight", shiftKey: true, repeat: true })
    expect(wheel()).toHaveAttribute("aria-valuenow", "112")
    expect(onCommit).not.toHaveBeenCalled()
    fireEvent.keyUp(wheel(), { key: "ArrowRight" })
    expect(onCommit).toHaveBeenCalledTimes(1)
  })

  it("Up/Down change saturation within 0…100", () => {
    render(<Harness onCommit={() => {}} />)
    fireEvent.keyDown(wheel(), { key: "ArrowUp", shiftKey: true })
    fireEvent.keyUp(wheel(), { key: "ArrowUp" })
    expect(wheel()).toHaveAttribute("aria-valuetext", "Hue 100 degrees, saturation 60")
  })

  it("Escape during a key run restores the value and commits nothing", () => {
    const onCommit = vi.fn()
    render(<Harness onCommit={onCommit} />)
    fireEvent.keyDown(wheel(), { key: "ArrowLeft", shiftKey: true })
    expect(wheel()).toHaveAttribute("aria-valuenow", "90")
    fireEvent.keyDown(wheel(), { key: "Escape" })
    fireEvent.keyUp(wheel(), { key: "ArrowLeft" })
    expect(wheel()).toHaveAttribute("aria-valuenow", "100")
    expect(onCommit).not.toHaveBeenCalled()
  })

  it("numeric hue field mirrors the wheel and commits on Enter", () => {
    const onCommit = vi.fn()
    render(<Harness onCommit={onCommit} />)
    const hue = screen.getByRole("textbox", { name: "Shadows hue" })
    fireEvent.focus(hue)
    fireEvent.change(hue, { target: { value: "200" } })
    frame()
    expect(wheel()).toHaveAttribute("aria-valuenow", "200")
    fireEvent.keyDown(hue, { key: "Enter" })
    expect(onCommit).toHaveBeenCalledTimes(1)
  })

  it("ArrowDown lowers saturation (never below 0) and unrelated keys are ignored", () => {
    const onCommit = vi.fn()
    render(<Harness onCommit={onCommit} />)
    fireEvent.keyDown(wheel(), { key: "ArrowDown", shiftKey: true })
    fireEvent.keyUp(wheel(), { key: "ArrowDown" })
    expect(wheel()).toHaveAttribute("aria-valuetext", "Hue 100 degrees, saturation 40")
    expect(onCommit).toHaveBeenCalledTimes(1)
    fireEvent.keyDown(wheel(), { key: "a" })
    fireEvent.keyUp(wheel(), { key: "a" })
    expect(wheel()).toHaveAttribute("aria-valuetext", "Hue 100 degrees, saturation 40")
    expect(onCommit).toHaveBeenCalledTimes(1)
    for (let i = 0; i < 5; i++) fireEvent.keyDown(wheel(), { key: "ArrowDown", shiftKey: true })
    expect(wheel()).toHaveAttribute("aria-valuetext", "Hue 100 degrees, saturation 0")
  })

  it("a pointer drag follows the pointer's hue and saturation and commits once on release", () => {
    // The wheel is a 100 px square at the origin: its centre is (50, 50).
    vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockReturnValue({
      left: 0,
      top: 0,
      right: 100,
      bottom: 100,
      width: 100,
      height: 100,
      x: 0,
      y: 0,
      toJSON: () => ({})
    })
    HTMLElement.prototype.setPointerCapture = () => {}
    HTMLElement.prototype.releasePointerCapture = () => {}
    const onCommit = vi.fn()
    render(<Harness onCommit={onCommit} />)
    // Straight right of the centre, halfway to the edge: hue 90, saturation 50.
    fireEvent.pointerDown(wheel(), { clientX: 75, clientY: 50, pointerId: 1 })
    expect(wheel()).toHaveAttribute("aria-valuetext", "Hue 90 degrees, saturation 50")
    // Straight below the centre, at the edge: hue 180, saturation 100.
    fireEvent.pointerMove(wheel(), { clientX: 50, clientY: 100, pointerId: 1 })
    expect(wheel()).toHaveAttribute("aria-valuetext", "Hue 180 degrees, saturation 100")
    expect(onCommit).not.toHaveBeenCalled()
    fireEvent.pointerUp(wheel(), { pointerId: 1 })
    expect(onCommit).toHaveBeenCalledTimes(1)
    // Moving after the release changes nothing.
    fireEvent.pointerMove(wheel(), { clientX: 0, clientY: 50, pointerId: 1 })
    expect(wheel()).toHaveAttribute("aria-valuetext", "Hue 180 degrees, saturation 100")
  })

  it("double-clicking the wheel resets it to neutral in one commit", () => {
    const onCommit = vi.fn()
    render(<Harness onCommit={onCommit} />)
    fireEvent.doubleClick(wheel())
    expect(wheel()).toHaveAttribute("aria-valuetext", "Hue 0 degrees, saturation 0")
    expect(onCommit).toHaveBeenCalledTimes(1)
  })
})
