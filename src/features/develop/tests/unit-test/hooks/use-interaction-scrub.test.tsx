/** useInteractionScrub pairs begin/end, ignores repeats and ends on unmount; a drag source calls it. */
import { describe, it, expect, beforeEach, afterEach } from "bun:test"
import { act, cleanup, fireEvent, render, renderHook, screen } from "@testing-library/react"
import { useState } from "react"
import { useEditorStore } from "../../../stores"
import { useInteractionScrub } from "../../../hooks"
import { ColorWheel } from "../../../components/edit-panel/components/ColorWheel"
import type { ColorWheelValue } from "@/features/develop/components/edit-panel/types/color-wheel.types"

const count = () => useEditorStore.getState().interactions
beforeEach(() => useEditorStore.setState(useEditorStore.getInitialState(), true))
afterEach(cleanup)

describe("useInteractionScrub", () => {
  it("ignores repeated states and ends the interaction on unmount", () => {
    const { result, unmount } = renderHook(() => useInteractionScrub())
    act(() => result.current(true))
    act(() => result.current(true))
    expect(count()).toBe(1)
    unmount()
    expect(count()).toBe(0)
  })

  it("a wheel drag begins on pointer down and ends on cancel", () => {
    function Harness() {
      const [v, setV] = useState<ColorWheelValue>({ hue: 100, sat: 50, lum: 0 })
      return <ColorWheel label="Shadows" value={v} onChange={setV} onCommit={() => {}} />
    }
    render(<Harness />)
    const wheel = screen.getByRole("slider", { name: "Shadows hue and saturation" })
    wheel.setPointerCapture = () => {}
    fireEvent.pointerDown(wheel, { pointerId: 1, clientX: 10, clientY: 10 })
    expect(count()).toBe(1)
    fireEvent.pointerCancel(wheel, { pointerId: 1 })
    expect(count()).toBe(0)
  })
})
