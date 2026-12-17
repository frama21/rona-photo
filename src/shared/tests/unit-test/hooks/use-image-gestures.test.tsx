import { afterEach, beforeEach, describe, expect, it, vi } from "bun:test"
import { act, renderHook } from "@testing-library/react"
import { useImageGestures } from "@/shared/hooks"
import type { GestureHandlers } from "@/shared/types/gestures.types"

let el: HTMLDivElement

beforeEach(() => {
  vi.useFakeTimers()
  el = document.createElement("div")
  document.body.append(el)
})
afterEach(() => {
  vi.useRealTimers()
  el.remove()
})

/** A pointer event with the given time stamp (the fake DOM stamps events with the real clock). */
function pointer(type: string, id: number, x: number, y: number, t: number) {
  const e = new PointerEvent(type, { pointerId: id, clientX: x, clientY: y, bubbles: true })
  Object.defineProperty(e, "timeStamp", { value: t })
  return e
}
const down = (id: number, x: number, y: number, t = 0) => el.dispatchEvent(pointer("pointerdown", id, x, y, t))
const move = (id: number, x: number, y: number, t = 0) => window.dispatchEvent(pointer("pointermove", id, x, y, t))
const up = (id: number, x: number, y: number, t = 0) => window.dispatchEvent(pointer("pointerup", id, x, y, t))
const cancel = (id: number, t = 0) => window.dispatchEvent(pointer("pointercancel", id, 0, 0, t))

function setup(handlers: GestureHandlers, enabled = true) {
  return renderHook(() => useImageGestures({ current: el }, handlers, enabled))
}

describe("taps", () => {
  it("a quick press and release is a tap; a slow one is nothing", () => {
    const onTap = vi.fn()
    setup({ onTap })
    down(1, 10, 10, 0)
    up(1, 10, 10, 100)
    expect(onTap).toHaveBeenCalledTimes(1)

    down(1, 10, 10, 1000)
    up(1, 10, 10, 1400)
    expect(onTap).toHaveBeenCalledTimes(1)
  })

  it("a second tap within the double-tap delay is a double-tap and not another tap", () => {
    const onTap = vi.fn()
    const onDoubleTap = vi.fn()
    setup({ onTap, onDoubleTap })
    down(1, 10, 10, 0)
    up(1, 10, 10, 50)
    down(1, 10, 10, 100)
    up(1, 10, 10, 150)
    expect(onTap).toHaveBeenCalledTimes(1)
    expect(onDoubleTap).toHaveBeenCalledTimes(1)

    // The pair is used up: the next tap starts over as a single tap.
    down(1, 10, 10, 200)
    up(1, 10, 10, 250)
    expect(onTap).toHaveBeenCalledTimes(2)
  })

  it("two taps further apart than the delay are two single taps", () => {
    const onTap = vi.fn()
    const onDoubleTap = vi.fn()
    setup({ onTap, onDoubleTap })
    down(1, 10, 10, 0)
    up(1, 10, 10, 50)
    down(1, 10, 10, 600)
    up(1, 10, 10, 650)
    expect(onTap).toHaveBeenCalledTimes(2)
    expect(onDoubleTap).not.toHaveBeenCalled()
  })

  it("a release far from the press without any move event is not a tap", () => {
    const onTap = vi.fn()
    setup({ onTap })
    down(1, 0, 0, 0)
    up(1, 40, 0, 50)
    expect(onTap).not.toHaveBeenCalled()
  })

  it("is inert when disabled", () => {
    const onTap = vi.fn()
    setup({ onTap }, false)
    down(1, 0, 0, 0)
    up(1, 0, 0, 50)
    expect(onTap).not.toHaveBeenCalled()
  })
})

describe("pan and swipe", () => {
  it("pans with the movement since the last event once past the tap threshold", () => {
    const onPan = vi.fn()
    const onTap = vi.fn()
    setup({ onPan, onTap })
    down(1, 100, 100, 0)
    move(1, 104, 100, 10) // still within the tap threshold
    expect(onPan).not.toHaveBeenCalled()
    move(1, 120, 110, 20)
    move(1, 130, 110, 30)
    expect(onPan.mock.calls).toEqual([
      [16, 10],
      [10, 0]
    ])
    up(1, 130, 110, 700)
    expect(onTap).not.toHaveBeenCalled()
  })

  it("a quick long drag is a swipe in its direction, a slow one is not", () => {
    const onSwipe = vi.fn()
    setup({ onSwipe })
    down(1, 100, 100, 0)
    move(1, 160, 100, 50)
    move(1, 200, 100, 100)
    up(1, 200, 100, 150)
    expect(onSwipe).toHaveBeenLastCalledWith("right")

    down(1, 100, 100, 1000)
    move(1, 100, 20, 1100)
    up(1, 100, 20, 1200)
    expect(onSwipe).toHaveBeenLastCalledWith("up")
    expect(onSwipe).toHaveBeenCalledTimes(2)

    down(1, 100, 100, 3000)
    move(1, 200, 100, 3100)
    up(1, 200, 100, 3500)
    expect(onSwipe).toHaveBeenCalledTimes(2)
  })

  it("a short quick drag is neither a swipe nor a tap", () => {
    const onSwipe = vi.fn()
    const onTap = vi.fn()
    setup({ onSwipe, onTap })
    down(1, 100, 100, 0)
    move(1, 120, 100, 30)
    up(1, 120, 100, 60)
    expect(onSwipe).not.toHaveBeenCalled()
    expect(onTap).not.toHaveBeenCalled()
  })

  it("a cancelled pointer ends the gesture without a swipe, and moves of other pointers are ignored", () => {
    const onSwipe = vi.fn()
    const onPan = vi.fn()
    setup({ onSwipe, onPan })
    down(1, 100, 100, 0)
    move(7, 300, 300, 10) // unknown pointer
    move(1, 200, 100, 20)
    expect(onPan).toHaveBeenCalledTimes(1)
    cancel(1, 40)
    expect(onSwipe).not.toHaveBeenCalled()
    // Listeners were detached: later moves do nothing.
    move(1, 300, 100, 50)
    expect(onPan).toHaveBeenCalledTimes(1)
  })
})

describe("long press", () => {
  it("fires after the delay when the finger stays still, and the release is then not a tap", () => {
    const onLongPress = vi.fn()
    const onTap = vi.fn()
    setup({ onLongPress, onTap })
    down(1, 10, 10, 0)
    act(() => void vi.advanceTimersByTime(499))
    expect(onLongPress).not.toHaveBeenCalled()
    act(() => void vi.advanceTimersByTime(1))
    expect(onLongPress).toHaveBeenCalledTimes(1)
    up(1, 10, 10, 520)
    expect(onTap).not.toHaveBeenCalled()
  })

  it("is cancelled by panning, by a second finger and by an early release", () => {
    const onLongPress = vi.fn()
    setup({ onLongPress })
    down(1, 10, 10, 0)
    move(1, 60, 10, 10)
    up(1, 60, 10, 20)
    act(() => void vi.advanceTimersByTime(600))

    down(1, 10, 10, 1000)
    down(2, 50, 10, 1010)
    up(2, 50, 10, 1020)
    up(1, 10, 10, 1030)
    act(() => void vi.advanceTimersByTime(600))

    down(1, 10, 10, 2000)
    up(1, 10, 10, 2050)
    act(() => void vi.advanceTimersByTime(600))
    expect(onLongPress).not.toHaveBeenCalled()
  })
})

describe("pinch and rotate", () => {
  it("reports the distance ratio since the last move and the centre, and nothing when it did not change", () => {
    const onPinch = vi.fn()
    setup({ onPinch })
    down(1, 100, 100, 0)
    down(2, 200, 100, 5)
    move(2, 300, 100, 10) // 100 -> 200 apart
    expect(onPinch).toHaveBeenCalledTimes(1)
    expect(onPinch).toHaveBeenLastCalledWith(2, { x: 200, y: 100 })
    move(2, 300, 100, 20) // same spot: ratio 1
    expect(onPinch).toHaveBeenCalledTimes(1)
    move(2, 200, 100, 30)
    expect(onPinch).toHaveBeenLastCalledWith(0.5, { x: 150, y: 100 })
  })

  it("rotates only past the threshold, first with the accumulated twist and then with each increment", () => {
    const onRotate = vi.fn()
    setup({ onRotate })
    down(1, 0, 0, 0)
    down(2, 100, 0, 5)
    // a 10 degree twist (below the 15 degree threshold): nothing yet
    move(2, 100 * Math.cos(Math.PI / 18), 100 * Math.sin(Math.PI / 18), 10)
    expect(onRotate).not.toHaveBeenCalled()
    // 20 degrees in total: first call carries it all
    move(2, 100 * Math.cos(Math.PI / 9), 100 * Math.sin(Math.PI / 9), 20)
    expect(onRotate).toHaveBeenCalledTimes(1)
    expect(onRotate.mock.calls[0][0]).toBeCloseTo(20, 5)
    // then increments only, and a move that does not turn the line is silent
    move(2, 100 * Math.cos(Math.PI / 6), 100 * Math.sin(Math.PI / 6), 30)
    expect(onRotate).toHaveBeenCalledTimes(2)
    expect(onRotate.mock.calls[1][0]).toBeCloseTo(10, 5)
    move(2, 200 * Math.cos(Math.PI / 6), 200 * Math.sin(Math.PI / 6), 40)
    expect(onRotate).toHaveBeenCalledTimes(2)
  })

  it("lifting one finger ends the pinch without a tap and the other finger carries on as a pan", () => {
    const onPinch = vi.fn()
    const onTap = vi.fn()
    const onPan = vi.fn()
    setup({ onPinch, onTap, onPan })
    down(1, 100, 100, 0)
    down(2, 200, 100, 5)
    move(2, 250, 100, 10)
    expect(onPinch).toHaveBeenCalledTimes(1)
    up(1, 100, 100, 20)
    // finger 2 now pans from where it is, not from where the first finger started
    move(2, 270, 120, 30)
    expect(onPan).toHaveBeenLastCalledWith(20, 20)
    expect(onPinch).toHaveBeenCalledTimes(1)
    up(2, 270, 120, 40)
    expect(onTap).not.toHaveBeenCalled()

    // the next touch is a clean start again
    down(1, 10, 10, 1000)
    up(1, 10, 10, 1050)
    expect(onTap).toHaveBeenCalledTimes(1)
  })

  it("works without any pinch or rotate handler", () => {
    setup({})
    expect(() => {
      down(1, 100, 100, 0)
      down(2, 200, 100, 5)
      move(2, 300, 150, 10)
      up(2, 300, 150, 20)
      up(1, 100, 100, 30)
    }).not.toThrow()
  })
})

describe("cleanup", () => {
  it("stops listening on unmount, including a gesture in flight", () => {
    const onPan = vi.fn()
    const onTap = vi.fn()
    const { unmount } = setup({ onPan, onTap })
    down(1, 0, 0, 0)
    unmount()
    move(1, 80, 0, 10)
    expect(onPan).not.toHaveBeenCalled()
    down(1, 0, 0, 100)
    up(1, 0, 0, 120)
    expect(onTap).not.toHaveBeenCalled()
  })
})
