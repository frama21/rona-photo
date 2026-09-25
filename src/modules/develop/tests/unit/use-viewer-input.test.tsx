import { describe, it, expect, vi, beforeEach, afterEach } from "vitest"
import { act, renderHook } from "@testing-library/react"
import { useAppStore } from "@/app/stores"
import { useViewerInput } from "../../components/viewer/lib/use-viewer-input"

const geometry = {
  viewRef: { current: { displayScale: 1, fit: 1 } },
  dispRef: { current: { dispW: 100, dispH: 100 } },
  zoomAround: vi.fn(),
  toggleFit100: vi.fn()
} as never

function touch(el: HTMLElement, type: string, x = 0, y = 0) {
  el.dispatchEvent(
    new PointerEvent(type, { pointerType: "touch", pointerId: 1, bubbles: true, clientX: x, clientY: y })
  )
}

describe("touch peek (phone stand-in for Compare)", () => {
  let stage: HTMLDivElement
  beforeEach(() => {
    vi.useFakeTimers()
    stage = document.createElement("div")
    document.body.append(stage)
    useAppStore.getState().editor.setBeforeAfter(false)
    renderHook(() =>
      useViewerInput({
        stageRef: { current: stage },
        canvasPulseRef: { current: null },
        geometry,
        imageId: "a",
        gesturesEnabled: true
      })
    )
  })
  afterEach(() => {
    vi.useRealTimers()
    stage.remove()
  })

  it("shows the original while a finger is held still and hides it on release", () => {
    touch(stage, "pointerdown", 10, 10)
    act(() => void vi.advanceTimersByTime(300))
    expect(useAppStore.getState().editor.beforeAfter).toBe(true)
    act(() => touch(window as never, "pointerup"))
    expect(useAppStore.getState().editor.beforeAfter).toBe(false)
  })

  it("does not peek when the finger moves (pan) or a second finger lands (pinch)", () => {
    touch(stage, "pointerdown", 10, 10)
    touch(stage, "pointermove", 40, 10)
    act(() => void vi.advanceTimersByTime(300))
    expect(useAppStore.getState().editor.beforeAfter).toBe(false)
    touch(window as never, "pointerup")

    touch(stage, "pointerdown", 10, 10)
    touch(stage, "pointerdown", 50, 50)
    act(() => void vi.advanceTimersByTime(300))
    expect(useAppStore.getState().editor.beforeAfter).toBe(false)
  })

  it("ignores a mouse press", () => {
    stage.dispatchEvent(new PointerEvent("pointerdown", { pointerType: "mouse", bubbles: true }))
    act(() => void vi.advanceTimersByTime(300))
    expect(useAppStore.getState().editor.beforeAfter).toBe(false)
  })
})
