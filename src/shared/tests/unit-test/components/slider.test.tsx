/** Slider + NumberField on the shared interaction model (SRS-CTL-001…008). */
import { describe, it, expect, vi, afterEach, beforeEach } from "bun:test"
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react"
import { useState } from "react"
import { NumberField, Slider } from "@/shared/components/ui"

beforeEach(() => {
  // Deterministic frames: every rAF callback runs on the next microtask-ish tick we control.
  vi.useFakeTimers()
  vi.spyOn(window, "requestAnimationFrame").mockImplementation(
    cb => setTimeout(() => cb(0), 16) as unknown as number
  )
  vi.spyOn(window, "cancelAnimationFrame").mockImplementation(id => clearTimeout(id))
  // jsdom has no layout: a 200 px wide track starting at x = 0.
  vi.spyOn(Element.prototype, "getBoundingClientRect").mockReturnValue({
    left: 0,
    right: 200,
    width: 200,
    top: 0,
    bottom: 6,
    height: 6,
    x: 0,
    y: 0,
    toJSON: () => ({})
  })
})
afterEach(() => {
  cleanup()
  vi.useRealTimers()
  vi.restoreAllMocks()
})

const frame = () => act(() => void vi.advanceTimersByTime(20))

function Harness({
  onLive,
  onCommit,
  onScrub
}: {
  onLive?: (v: number) => void
  onCommit?: (v: number) => void
  onScrub?: (b: boolean) => void
}) {
  const [v, setV] = useState(0)
  return (
    <Slider
      aria-label="Exposure"
      min={-100}
      max={100}
      step={1}
      value={[v]}
      valueText={x => `${x > 0 ? "+" : ""}${x} EV`}
      onValueChange={([x]) => {
        setV(x)
        onLive?.(x)
      }}
      onValueCommit={([x]) => onCommit?.(x)}
      onScrubChange={onScrub}
    />
  )
}
const slider = () => screen.getByRole("slider", { name: "Exposure" })

describe("Slider ARIA and keyboard (SRS-CTL-004, 007)", () => {
  it("exposes slider semantics with min, max, now and text", () => {
    render(<Harness />)
    expect(slider()).toHaveAttribute("aria-valuemin", "-100")
    expect(slider()).toHaveAttribute("aria-valuemax", "100")
    expect(slider()).toHaveAttribute("aria-valuenow", "0")
    expect(slider()).toHaveAttribute("aria-valuetext", "0 EV")
  })

  it("arrows step by one, Shift by ten, PageUp/PageDown by ten, Home/End jump", () => {
    render(<Harness />)
    const key = (k: string, extra = {}) => {
      fireEvent.keyDown(slider(), { key: k, ...extra })
      fireEvent.keyUp(slider(), { key: k })
      frame()
    }
    key("ArrowRight")
    expect(slider()).toHaveAttribute("aria-valuenow", "1")
    key("ArrowRight", { shiftKey: true })
    expect(slider()).toHaveAttribute("aria-valuenow", "11")
    key("PageDown")
    expect(slider()).toHaveAttribute("aria-valuenow", "1")
    key("ArrowLeft")
    expect(slider()).toHaveAttribute("aria-valuenow", "0")
    key("End")
    expect(slider()).toHaveAttribute("aria-valuenow", "100")
    key("Home")
    expect(slider()).toHaveAttribute("aria-valuenow", "-100")
  })

  it("holding a key gives many live values and ONE commit, on release, with the last value", () => {
    const onLive = vi.fn()
    const onCommit = vi.fn()
    render(<Harness onLive={onLive} onCommit={onCommit} />)
    for (let i = 0; i < 5; i++) {
      fireEvent.keyDown(slider(), { key: "ArrowRight", repeat: i > 0 })
      frame()
    }
    expect(onCommit).not.toHaveBeenCalled()
    fireEvent.keyUp(slider(), { key: "ArrowRight" })
    expect(onCommit).toHaveBeenCalledTimes(1)
    expect(onCommit).toHaveBeenCalledWith(5)
    expect(onLive).toHaveBeenLastCalledWith(5)
  })

  it("Escape during a key edit restores the value and commits nothing", () => {
    const onCommit = vi.fn()
    render(<Harness onCommit={onCommit} />)
    fireEvent.keyDown(slider(), { key: "ArrowRight", shiftKey: true })
    frame()
    expect(slider()).toHaveAttribute("aria-valuenow", "10")
    fireEvent.keyDown(slider(), { key: "Escape" })
    fireEvent.keyUp(slider(), { key: "ArrowRight" })
    expect(slider()).toHaveAttribute("aria-valuenow", "0")
    expect(onCommit).not.toHaveBeenCalled()
  })
})

describe("Slider pointer (SRS-CTL-001, 006, 009)", () => {
  it("a drag reports live values, one commit equal to the last live value, and a matching scrub pair", () => {
    const onLive = vi.fn()
    const onCommit = vi.fn()
    const onScrub = vi.fn()
    render(<Harness onLive={onLive} onCommit={onCommit} onScrub={onScrub} />)
    fireEvent.pointerDown(slider(), { clientX: 100, pointerId: 1, button: 0 }) // centre → 0
    fireEvent.pointerMove(slider(), { clientX: 150, pointerId: 1, buttons: 1 })
    fireEvent.pointerMove(slider(), { clientX: 180, pointerId: 1, buttons: 1 })
    frame()
    fireEvent.pointerUp(slider(), { clientX: 180, pointerId: 1, buttons: 1 })
    expect(onCommit).toHaveBeenCalledTimes(1)
    expect(onCommit).toHaveBeenCalledWith(onLive.mock.calls.at(-1)?.[0])
    expect(onCommit).toHaveBeenCalledWith(80)
    expect(onScrub.mock.calls).toEqual([[true], [false]])
  })

  it("coalesces live values to one per frame", () => {
    const onLive = vi.fn()
    render(<Harness onLive={onLive} />)
    fireEvent.pointerDown(slider(), { clientX: 100, pointerId: 1, button: 0 })
    for (let x = 101; x <= 140; x++) fireEvent.pointerMove(slider(), { clientX: x, pointerId: 1, buttons: 1 })
    expect(onLive.mock.calls).toHaveLength(0) // nothing before the frame
    frame()
    expect(onLive).toHaveBeenCalledTimes(1)
    expect(onLive).toHaveBeenLastCalledWith(40)
  })

  it("a mouse move with no button held ends the drag (missed pointerup)", () => {
    const onCommit = vi.fn()
    render(<Harness onCommit={onCommit} />)
    fireEvent.pointerDown(slider(), { clientX: 100, pointerId: 1, button: 0 })
    fireEvent.pointerMove(slider(), { clientX: 150, pointerId: 1, buttons: 1 })
    frame()
    fireEvent.pointerMove(slider(), { clientX: 190, pointerId: 1, buttons: 0 })
    frame()
    expect(slider()).toHaveAttribute("aria-valuenow", "50")
    expect(onCommit).toHaveBeenCalledTimes(1)
  })

  it("Escape mid-drag restores the pre-drag value, commits nothing, and ends the scrub", () => {
    const onCommit = vi.fn()
    const onScrub = vi.fn()
    render(<Harness onCommit={onCommit} onScrub={onScrub} />)
    fireEvent.pointerDown(slider(), { clientX: 100, pointerId: 1, button: 0 })
    fireEvent.pointerMove(slider(), { clientX: 190, pointerId: 1, buttons: 1 })
    frame()
    expect(slider()).toHaveAttribute("aria-valuenow", "90")
    fireEvent.keyDown(slider(), { key: "Escape" })
    fireEvent.pointerUp(slider(), { clientX: 190, pointerId: 1 })
    expect(slider()).toHaveAttribute("aria-valuenow", "0")
    expect(onCommit).not.toHaveBeenCalled()
    expect(onScrub.mock.calls).toEqual([[true], [false]])
  })

  it("unmounting mid-gesture releases the scrub flag (the mask overlay cannot stay hidden)", () => {
    const onScrub = vi.fn()
    const { unmount } = render(<Harness onScrub={onScrub} />)
    fireEvent.pointerDown(slider(), { clientX: 120, pointerId: 1, button: 0 })
    unmount()
    expect(onScrub.mock.calls).toEqual([[true], [false]])
  })

  it("a vertical touch swipe scrolls the panel and never edits the slider", () => {
    const onLive = vi.fn()
    const onCommit = vi.fn()
    render(<Harness onLive={onLive} onCommit={onCommit} />)
    const touch = { pointerId: 2, pointerType: "touch" }
    fireEvent.pointerDown(slider(), { ...touch, clientX: 180, clientY: 50, button: 0 })
    fireEvent.pointerMove(slider(), { ...touch, clientX: 182, clientY: 30 })
    fireEvent.pointerCancel(slider(), touch) // the browser claimed the scroll
    frame()
    expect(onLive).not.toHaveBeenCalled()
    expect(onCommit).not.toHaveBeenCalled()
  })

  it("a sideways touch drags; a still tap jumps and commits once", () => {
    const onCommit = vi.fn()
    render(<Harness onCommit={onCommit} />)
    const touch = { pointerId: 3, pointerType: "touch", button: 0 }
    fireEvent.pointerDown(slider(), { ...touch, clientX: 100, clientY: 10 })
    fireEvent.pointerMove(slider(), { ...touch, clientX: 104, clientY: 10 }) // under the slop: still undecided
    expect(slider()).toHaveAttribute("aria-valuenow", "0")
    fireEvent.pointerMove(slider(), { ...touch, clientX: 150, clientY: 12 }) // recognised here: no jump
    expect(slider()).toHaveAttribute("aria-valuenow", "0")
    // The touched child losing its implicit capture must not end the drag (it bubbles to the slider).
    fireEvent(slider().firstElementChild!, new Event("lostpointercapture", { bubbles: true }))
    fireEvent.pointerMove(slider(), { ...touch, clientX: 200, clientY: 12 }) // relative: +50 px = +50
    frame()
    fireEvent.pointerUp(slider(), { ...touch, clientX: 200, clientY: 12 })
    expect(onCommit).toHaveBeenLastCalledWith(50)

    fireEvent.pointerDown(slider(), { ...touch, clientX: 20, clientY: 10 })
    fireEvent.pointerUp(slider(), { ...touch, clientX: 20, clientY: 10 })
    expect(onCommit).toHaveBeenCalledTimes(2)
    expect(onCommit).toHaveBeenLastCalledWith(-80)
  })

  it("a disabled slider ignores input", () => {
    const onLive = vi.fn()
    render(<Slider aria-label="Off" disabled value={[0]} onValueChange={onLive} />)
    fireEvent.pointerDown(screen.getByRole("slider", { name: "Off" }), { clientX: 150, button: 0, pointerId: 1 })
    fireEvent.keyDown(screen.getByRole("slider", { name: "Off" }), { key: "ArrowRight" })
    frame()
    expect(onLive).not.toHaveBeenCalled()
  })
})

describe("NumberField (SRS-CTL-004)", () => {
  function Field({ onLive, onCommit }: { onLive?: (v: number) => void; onCommit?: (v: number) => void }) {
    const [v, setV] = useState(5)
    return (
      <NumberField
        aria-label="Value"
        value={v}
        min={-10}
        max={10}
        step={1}
        onValueChange={x => {
          setV(x)
          onLive?.(x)
        }}
        onValueCommit={onCommit}
      />
    )
  }
  const input = () => screen.getByRole("textbox", { name: "Value" })

  it("typing goes live (clamped) and Enter commits once", () => {
    const onLive = vi.fn()
    const onCommit = vi.fn()
    render(<Field onLive={onLive} onCommit={onCommit} />)
    fireEvent.focus(input())
    fireEvent.change(input(), { target: { value: "99" } })
    frame()
    expect(onLive).toHaveBeenLastCalledWith(10)
    fireEvent.keyDown(input(), { key: "Enter" })
    expect(onCommit).toHaveBeenCalledTimes(1)
    expect(onCommit).toHaveBeenCalledWith(10)
    expect(input()).toHaveValue("10")
  })

  it("Escape reverts to the value before editing with no commit", () => {
    const onCommit = vi.fn()
    render(<Field onCommit={onCommit} />)
    fireEvent.focus(input())
    fireEvent.change(input(), { target: { value: "-3" } })
    frame()
    fireEvent.keyDown(input(), { key: "Escape" })
    expect(input()).toHaveValue("5")
    expect(onCommit).not.toHaveBeenCalled()
  })

  it("ignores text that is not a number and commits nothing when the value is unchanged", () => {
    const onLive = vi.fn()
    const onCommit = vi.fn()
    render(<Field onLive={onLive} onCommit={onCommit} />)
    fireEvent.focus(input())
    fireEvent.change(input(), { target: { value: "abc" } })
    fireEvent.change(input(), { target: { value: "" } })
    frame()
    fireEvent.blur(input())
    expect(onLive).not.toHaveBeenCalled()
    expect(onCommit).not.toHaveBeenCalled()
    expect(input()).toHaveValue("5")
  })

  it("blur commits an edit; arrows step by one, Shift by ten", () => {
    const onCommit = vi.fn()
    render(<Field onCommit={onCommit} />)
    fireEvent.focus(input())
    fireEvent.keyDown(input(), { key: "ArrowUp" })
    fireEvent.keyUp(input(), { key: "ArrowUp" })
    frame()
    expect(onCommit).toHaveBeenLastCalledWith(6)
    fireEvent.keyDown(input(), { key: "ArrowDown", shiftKey: true })
    fireEvent.keyUp(input(), { key: "ArrowDown" })
    frame()
    expect(onCommit).toHaveBeenLastCalledWith(-4)
  })
})

describe("Slider wheel and touch scroll", () => {
  const wheel = (init: WheelEventInit) => {
    const event = new WheelEvent("wheel", { bubbles: true, cancelable: true, ...init })
    // The fake DOM's wheel event drops the modifier from its init.
    if (init.shiftKey) Object.defineProperty(event, "shiftKey", { value: true })
    act(() => void slider().dispatchEvent(event))
    return event
  }

  it("a focused slider takes the wheel: one step per 50 px, ten with Shift, committed once it settles", () => {
    const onLive = vi.fn()
    const onCommit = vi.fn()
    render(<Harness onLive={onLive} onCommit={onCommit} />)
    slider().focus()
    const up = wheel({ deltaY: -50 })
    expect(up.defaultPrevented).toBe(true)
    expect(slider().getAttribute("aria-valuenow")).toBe("1")
    wheel({ deltaY: -20 }) // under one step: nothing yet
    expect(slider().getAttribute("aria-valuenow")).toBe("1")
    wheel({ deltaY: -30 }) // the leftovers add up to one more
    expect(slider().getAttribute("aria-valuenow")).toBe("2")
    wheel({ deltaY: 50, shiftKey: true })
    expect(slider().getAttribute("aria-valuenow")).toBe("-8")
    expect(onCommit).not.toHaveBeenCalled()
    act(() => void vi.advanceTimersByTime(300))
    expect(onCommit).toHaveBeenCalledTimes(1)
    expect(onCommit).toHaveBeenCalledWith(-8)
  })

  it("reads line-mode wheels as 50 px per line, and a sideways wheel as the same", () => {
    render(<Harness />)
    slider().focus()
    wheel({ deltaY: -1, deltaMode: 1 })
    expect(slider().getAttribute("aria-valuenow")).toBe("1")
    wheel({ deltaX: -50 })
    expect(slider().getAttribute("aria-valuenow")).toBe("2")
  })

  it("an unfocused or disabled slider lets the panel scroll past it", () => {
    render(<Harness />)
    expect(wheel({ deltaY: -50 }).defaultPrevented).toBe(false)
    expect(slider().getAttribute("aria-valuenow")).toBe("0")
    cleanup()
    render(<Slider aria-label="Off" disabled value={[0]} onValueChange={vi.fn()} />)
    const off = screen.getByRole("slider", { name: "Off" })
    off.focus()
    const event = new WheelEvent("wheel", { bubbles: true, cancelable: true, deltaY: -50 })
    act(() => void off.dispatchEvent(event))
    expect(event.defaultPrevented).toBe(false)
  })

  it("keeps the panel from scrolling while a drag is on, and not otherwise", () => {
    render(<Harness />)
    const move = () => {
      const event = new Event("touchmove", { bubbles: true, cancelable: true })
      act(() => void slider().dispatchEvent(event))
      return event.defaultPrevented
    }
    expect(move()).toBe(false)
    fireEvent.pointerDown(slider(), { clientX: 100, pointerId: 1, button: 0 })
    expect(move()).toBe(true)
    fireEvent.pointerUp(slider(), { clientX: 100, pointerId: 1 })
    expect(move()).toBe(false)
  })
})
