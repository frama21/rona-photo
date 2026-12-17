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
})
