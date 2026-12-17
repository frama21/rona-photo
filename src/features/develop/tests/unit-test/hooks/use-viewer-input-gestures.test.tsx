/** Viewer input: Space-to-pan, Escape, twist peek with ease-back, rotate/flip cue, and what each touch gesture does. */
import { afterEach, beforeEach, describe, expect, it, vi } from "bun:test"
import { act, cleanup, renderHook } from "@testing-library/react"
import { mockModule } from "@/test/mock-module"
import { stubGlobal, unstubAllGlobals } from "@/test/globals"
import { resetStore } from "../../../../../test/store-test-utils"
import type { GestureHandlers } from "@/shared/types/gestures.types"

/** The gesture recogniser has its own tests: here the test calls the handlers it would call. */
let gestures: { handlers: GestureHandlers; enabled: boolean } | null = null
await mockModule("@/shared/hooks", async original => ({
  ...original,
  useImageGestures: (_ref: unknown, handlers: GestureHandlers, enabled = true) => {
    gestures = { handlers, enabled }
  }
}))

import { useAppStore } from "@/app/stores"
import { useEditorStore } from "../../../stores"
import { useViewerInput } from "../../../components/viewer/hooks/useViewerInput"
import { dispatchTransformPulse } from "../../../components/viewer/helpers/transform-pulse.helpers"

const ed = () => useEditorStore.getState()
const zoomAround = vi.fn()
const toggleFit100 = vi.fn()
const viewRef = { current: { displayScale: 1, fit: 1 } }
const dispRef = { current: { dispW: 400, dispH: 200 } }
const geometry = { viewRef, dispRef, zoomAround, toggleFit100 } as never

type Options = { canvas?: HTMLDivElement | null; imageId?: string; enabled?: boolean }
function mount({ canvas = null, imageId = "a", enabled = true }: Options = {}) {
  const stage = document.createElement("div")
  return renderHook(
    (props: { imageId: string }) =>
      useViewerInput({
        stageRef: { current: stage },
        canvasPulseRef: { current: canvas },
        geometry,
        imageId: props.imageId,
        gesturesEnabled: enabled
      }),
    { initialProps: { imageId } }
  )
}
const key = (type: "keydown" | "keyup", init: KeyboardEventInit, target: EventTarget = window) => {
  const e = new KeyboardEvent(type, { bubbles: true, cancelable: true, ...init })
  act(() => void target.dispatchEvent(e))
  return e
}
const handlers = () => gestures!.handlers

beforeEach(() => {
  vi.clearAllMocks()
  gestures = null
  viewRef.current = { displayScale: 1, fit: 1 }
  dispRef.current = { dispW: 400, dispH: 200 }
  delete document.documentElement.dataset.reduceMotion
  resetStore(["a", "b", "c"])
  useAppStore.setState(s => void (s.catalog.sort = { field: "fileName", direction: "asc" }))
  useEditorStore.setState(useEditorStore.getInitialState(), true)
  ed().openInEditor("a")
})
afterEach(() => {
  cleanup()
  unstubAllGlobals()
  vi.useRealTimers()
})

describe("keyboard", () => {
  it("holding Space switches to panning and keeps the page from scrolling; releasing ends it", () => {
    const { result } = mount()
    expect(result.current.spaceDown).toBe(false)
    const down = key("keydown", { code: "Space" })
    expect(down.defaultPrevented).toBe(true)
    expect(result.current.spaceDown).toBe(true)
    key("keydown", { code: "Space", repeat: true })
    expect(result.current.spaceDown).toBe(true)
    key("keyup", { code: "Space" })
    expect(result.current.spaceDown).toBe(false)
  })

  it("ignores keys typed into a text field", () => {
    const { result } = mount()
    const input = document.createElement("input")
    const area = document.createElement("textarea")
    const editable = document.createElement("div")
    Object.defineProperty(editable, "isContentEditable", { value: true })
    document.body.append(input, area, editable)
    ed().setActiveTool("brush")
    for (const el of [input, area, editable]) {
      expect(key("keydown", { code: "Space" }, el).defaultPrevented).toBe(false)
      key("keydown", { key: "Escape" }, el)
    }
    expect(result.current.spaceDown).toBe(false)
    expect(ed().activeTool).toBe("brush")
    input.remove()
    area.remove()
    editable.remove()
  })

  it("Escape leaves the active tool, except the crop tool which reverts itself first", () => {
    mount()
    ed().setActiveTool("brush")
    key("keydown", { key: "Escape" })
    expect(ed().activeTool).toBe("none")
    ed().setActiveTool("crop")
    key("keydown", { key: "Escape" })
    expect(ed().activeTool).toBe("crop")
  })

  it("stops listening on unmount", () => {
    const { unmount } = mount()
    unmount()
    ed().setActiveTool("brush")
    key("keydown", { key: "Escape" })
    expect(ed().activeTool).toBe("brush")
  })
})

describe("twist peek and its ease-back", () => {
  it("a two-finger twist turns the view, and releasing eases it back to level, then drops the transition", () => {
    vi.useFakeTimers()
    const { result } = mount()
    act(() => handlers().onRotate!(12))
    act(() => handlers().onRotate!(8))
    expect(result.current.viewRotation).toBe(20)
    expect(result.current.rotateEaseBack).toBe(false)
    act(() => void window.dispatchEvent(new Event("pointerup")))
    expect(result.current.viewRotation).toBe(0)
    expect(result.current.rotateEaseBack).toBe(true)
    act(() => void vi.advanceTimersByTime(230))
    expect(result.current.rotateEaseBack).toBe(false)
  })

  it("pointer cancel eases back too, and a release without a twist changes nothing", () => {
    vi.useFakeTimers()
    const { result } = mount()
    act(() => void window.dispatchEvent(new Event("pointerup")))
    expect(result.current.rotateEaseBack).toBe(false)
    act(() => handlers().onRotate!(5))
    act(() => void window.dispatchEvent(new Event("pointercancel")))
    expect(result.current.viewRotation).toBe(0)
    expect(result.current.rotateEaseBack).toBe(true)
  })

  it("ignores a twist while a tool owns the pointer", () => {
    const { result } = mount()
    ed().setActiveTool("crop")
    act(() => handlers().onRotate!(30))
    expect(result.current.viewRotation).toBe(0)
  })
})

describe("rotate and flip cue", () => {
  /** A canvas layer that records its animations. */
  const layer = () => {
    const el = document.createElement("div") as HTMLDivElement & { animate: unknown; getAnimations: unknown }
    const cancel = vi.fn()
    const animate = vi.fn()
    el.getAnimations = () => [{ cancel }] as never
    el.animate = animate
    return { el, cancel, animate }
  }

  it.each([
    ["rotateRight", "rotate(-90deg) scale(0.5)", "rotate(0deg) scale(1)"],
    ["rotateLeft", "rotate(90deg) scale(0.5)", "rotate(0deg) scale(1)"],
    ["flipH", "scaleX(-1)", "scaleX(1)"],
    ["flipV", "scaleY(-1)", "scaleY(1)"]
  ] as const)("%s plays its spin or mirror, shrunk to the short side while it sweeps", (kind, from, to) => {
    const { el, cancel, animate } = layer()
    mount({ canvas: el })
    act(() => dispatchTransformPulse(kind))
    expect(cancel).toHaveBeenCalledTimes(1)
    expect(animate).toHaveBeenCalledWith(
      [{ transform: from }, { transform: to }],
      expect.objectContaining({ duration: 260 })
    )
  })

  it("does not shrink while the display has no size", () => {
    dispRef.current = { dispW: 0, dispH: 0 }
    const { el, animate } = layer()
    mount({ canvas: el })
    act(() => dispatchTransformPulse("rotateLeft"))
    expect(animate.mock.calls[0][0][0]).toEqual({ transform: "rotate(90deg) scale(1)" })
  })

  it("stays still with reduced motion, and without a canvas layer", () => {
    const { el, animate } = layer()
    document.documentElement.dataset.reduceMotion = "true"
    mount({ canvas: el })
    act(() => dispatchTransformPulse("flipH"))
    expect(animate).not.toHaveBeenCalled()
    cleanup()
    delete document.documentElement.dataset.reduceMotion
    mount({ canvas: null })
    expect(() => act(() => dispatchTransformPulse("flipH"))).not.toThrow()
  })

  it("stops listening on unmount", () => {
    const { el, animate } = layer()
    const { unmount } = mount({ canvas: el })
    unmount()
    dispatchTransformPulse("flipV")
    expect(animate).not.toHaveBeenCalled()
  })
})

describe("quick menu", () => {
  it("opens at a point, closes on request, and closes when another photo opens", () => {
    const { result, rerender } = mount()
    act(() => result.current.openQuickMenu({ x: 5, y: 6 }))
    expect(result.current.quickMenu).toEqual({ x: 5, y: 6 })
    act(() => result.current.closeQuickMenu())
    expect(result.current.quickMenu).toBeNull()
    act(() => result.current.openQuickMenu({ x: 1, y: 2 }))
    rerender({ imageId: "b" })
    expect(result.current.quickMenu).toBeNull()
  })
})

describe("gestures", () => {
  it("are switched by gesturesEnabled", () => {
    mount({ enabled: false })
    expect(gestures!.enabled).toBe(false)
    cleanup()
    mount({ enabled: true })
    expect(gestures!.enabled).toBe(true)
  })

  it("a double tap toggles fit and 100% at the finger, unless a tool is active", () => {
    mount()
    act(() => handlers().onDoubleTap!({ clientX: 30, clientY: 40 } as PointerEvent))
    expect(toggleFit100).toHaveBeenCalledWith(30, 40)
    toggleFit100.mockClear()
    ed().setActiveTool("brush")
    act(() => handlers().onDoubleTap!({ clientX: 30, clientY: 40 } as PointerEvent))
    expect(toggleFit100).not.toHaveBeenCalled()
  })

  it("a pinch zooms around its centre, from the scale on screen", () => {
    viewRef.current = { displayScale: 2, fit: 1 }
    mount()
    act(() => handlers().onPinch!(1.5, { x: 70, y: 80 }))
    expect(zoomAround).toHaveBeenCalledWith(3, 70, 80)
  })

  it("a drag pans the photo once it is zoomed in, or while Space is held", () => {
    mount()
    act(() => handlers().onPan!(5, 5))
    expect(ed().pan).toEqual({ x: 0, y: 0 }) // at fit: nothing to pan
    viewRef.current = { displayScale: 2, fit: 1 }
    act(() => handlers().onPan!(5, -3))
    act(() => handlers().onPan!(5, -3))
    expect(ed().pan).toEqual({ x: 10, y: -6 })
    ed().setActiveTool("brush")
    act(() => handlers().onPan!(5, 5))
    expect(ed().pan).toEqual({ x: 10, y: -6 }) // a tool owns the pointer
    key("keydown", { code: "Space" })
    act(() => handlers().onPan!(1, 1))
    expect(ed().pan).toEqual({ x: 11, y: -5 })
  })

  describe("swipe", () => {
    const desktop = (matches: boolean) => stubGlobal("matchMedia", () => ({ matches }))

    it("moves to the next photo on a left swipe and the previous on a right swipe, on desktop at fit", () => {
      desktop(true)
      mount()
      act(() => handlers().onSwipe!("left"))
      expect(ed().editingImageId).toBe("b")
      act(() => handlers().onSwipe!("right"))
      expect(ed().editingImageId).toBe("a")
      act(() => handlers().onSwipe!("up"))
      expect(ed().editingImageId).toBe("a")
    })

    it("stays on the photo opened from the library on a phone", () => {
      desktop(false)
      mount()
      act(() => handlers().onSwipe!("left"))
      expect(ed().editingImageId).toBe("a")
    })

    it("stays put while zoomed in or while a tool is active", () => {
      desktop(true)
      mount()
      ed().setZoom(2)
      act(() => handlers().onSwipe!("left"))
      expect(ed().editingImageId).toBe("a")
      ed().setZoom(0)
      ed().setActiveTool("brush")
      act(() => handlers().onSwipe!("left"))
      expect(ed().editingImageId).toBe("a")
    })
  })
})
