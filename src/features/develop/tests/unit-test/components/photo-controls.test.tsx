/** Canvas previous/next/rate controls and the long-press quick-rating panel. */
import { describe, it, expect, vi, beforeEach, afterEach } from "bun:test"
import { cleanup, fireEvent, render, screen, act } from "@testing-library/react"
import { resetStore } from "@/test/store-test-utils"
import { useAppStore } from "@/app/stores"
import { useEditorStore } from "../../../stores"
import { PhotoControls } from "../../../components/viewer/components/PhotoControls"
import { QuickRatingMenu } from "../../../components/viewer/components/QuickRatingMenu"

beforeEach(() => {
  resetStore(["a", "b", "c"])
  useEditorStore.setState(useEditorStore.getInitialState(), true)
  useEditorStore.getState().openInEditor("b")
})
afterEach(cleanup)

const editing = () => useEditorStore.getState().editingImageId

describe("PhotoControls", () => {
  it("steps to the previous and next photo from the pill and from the edge buttons", () => {
    render(<PhotoControls onRate={() => {}} />)
    const prev = screen.getAllByRole("button", { name: "Previous photo", hidden: true })
    const next = screen.getAllByRole("button", { name: "Next photo", hidden: true })
    expect(prev).toHaveLength(2)
    expect(next).toHaveLength(2)
    fireEvent.click(next[1])
    expect(editing()).toBe("c")
    fireEvent.click(next[0]) // already last: stays
    expect(editing()).toBe("c")
    fireEvent.click(prev[0])
    expect(editing()).toBe("b")
    fireEvent.click(prev[1])
    expect(editing()).toBe("a")
  })

  it("hides the round edge buttons while a canvas tool is active but keeps the pill", () => {
    useEditorStore.getState().setActiveTool("crop")
    render(<PhotoControls onRate={() => {}} />)
    expect(screen.getAllByRole("button", { name: "Previous photo", hidden: true })).toHaveLength(1)
    expect(screen.getAllByRole("button", { name: "Next photo", hidden: true })).toHaveLength(1)
  })

  it("reports the centre top of the rate button to onRate", () => {
    const onRate = vi.fn<(a: { x: number; y: number }) => void>()
    render(<PhotoControls onRate={onRate} />)
    const rate = screen.getByRole("button", { name: "Rate, label and flag", hidden: true })
    rate.getBoundingClientRect = () => ({ left: 100, top: 40, width: 20, height: 20 }) as DOMRect
    fireEvent.click(rate)
    expect(onRate).toHaveBeenCalledWith({ x: 110, y: 40 })
  })
})

describe("QuickRatingMenu", () => {
  const image = () => useAppStore.getState().catalog.images.find(i => i.id === "b")!

  it("moves into the menu, setting rating, colour label and flags on the photo", () => {
    render(<QuickRatingMenu image={image()} point={{ x: 300, y: 400 }} onClose={() => {}} />)
    const panel = screen.getByRole("group", { name: "Quick rating" })
    expect(panel.contains(document.activeElement)).toBe(true)

    fireEvent.click(screen.getByRole("button", { name: /Rate 4|4 stars?/i, hidden: true }))
    expect(image().rating).toBe(4)

    fireEvent.click(screen.getByRole("button", { name: /Red/, hidden: true }))
    expect(image().colorLabel).toBe("red")

    fireEvent.click(screen.getByRole("button", { name: "Pick" }))
    expect(image().flag).toBe("pick")
    fireEvent.click(screen.getByRole("button", { name: "Reject" }))
    expect(image().flag).toBe("reject")
  })

  it("toggles an active label, pick and reject back off", () => {
    useAppStore.getState().catalog.setColorLabel(["b"], "red")
    useAppStore.getState().catalog.setFlag(["b"], "pick")
    const { rerender } = render(<QuickRatingMenu image={image()} point={{ x: 300, y: 400 }} onClose={() => {}} />)
    const red = screen.getByRole("button", { name: /Red/, hidden: true })
    expect(red.getAttribute("aria-pressed")).toBe("true")
    expect(screen.getByRole("button", { name: "Pick" }).getAttribute("aria-pressed")).toBe("true")
    fireEvent.click(red)
    fireEvent.click(screen.getByRole("button", { name: "Pick" }))
    expect(image().colorLabel).toBe("none")
    expect(image().flag).toBe("none")

    useAppStore.getState().catalog.setFlag(["b"], "reject")
    rerender(<QuickRatingMenu image={image()} point={{ x: 300, y: 400 }} onClose={() => {}} />)
    expect(screen.getByRole("button", { name: "Reject" }).getAttribute("aria-pressed")).toBe("true")
    fireEvent.click(screen.getByRole("button", { name: "Reject" }))
    expect(image().flag).toBe("none")
  })

  it("shows a custom colour label as one more pressed dot, painted with the hex, and clears it on a press", () => {
    useAppStore.getState().catalog.setColorLabel(["b"], "#14b8a6")
    render(<QuickRatingMenu image={image()} point={{ x: 300, y: 400 }} onClose={() => {}} />)
    const custom = screen.getByRole("button", { name: "#14b8a6 label", hidden: true })
    expect(custom.getAttribute("aria-pressed")).toBe("true")
    expect((custom.firstElementChild as HTMLElement).style.background).toBe("#14b8a6")
    expect(screen.getByRole("button", { name: /Red/, hidden: true }).getAttribute("aria-pressed")).toBe("false")
    fireEvent.click(custom)
    expect(image().colorLabel).toBe("none")
  })

  it("offers only the five presets while the photo has no custom colour", () => {
    render(<QuickRatingMenu image={image()} point={{ x: 300, y: 400 }} onClose={() => {}} />)
    const labels = screen.getByRole("group", { name: "Color label", hidden: true })
    expect(labels.querySelectorAll("button")).toHaveLength(5)
  })

  it("keeps the panel on screen: clamped to the window edges", () => {
    window.innerWidth = 1000
    window.innerHeight = 800
    render(<QuickRatingMenu image={image()} point={{ x: 2, y: 5 }} onClose={() => {}} />)
    const panel = screen.getByRole("group", { name: "Quick rating" })
    // Fake DOM has no layout (width 0 / height 0): x >= 8, y >= 20, both inside the window.
    expect(parseFloat(panel.style.left)).toBe(8)
    expect(parseFloat(panel.style.top)).toBe(20)
  })

  it("closes on Escape and on a press outside, but not on a press inside", () => {
    const onClose = vi.fn()
    render(<QuickRatingMenu image={image()} point={{ x: 300, y: 400 }} onClose={onClose} />)
    fireEvent.keyDown(window, { key: "a" })
    expect(onClose).not.toHaveBeenCalled()
    fireEvent.pointerDown(screen.getByRole("button", { name: "Pick" }))
    expect(onClose).not.toHaveBeenCalled()
    act(() => void fireEvent.pointerDown(document.body))
    expect(onClose).toHaveBeenCalledTimes(1)
    fireEvent.keyDown(window, { key: "Escape" })
    expect(onClose).toHaveBeenCalledTimes(2)
  })

  it("stops listening after unmount", () => {
    const onClose = vi.fn()
    const { unmount } = render(<QuickRatingMenu image={image()} point={{ x: 1, y: 1 }} onClose={onClose} />)
    unmount()
    fireEvent.keyDown(window, { key: "Escape" })
    fireEvent.pointerDown(document.body)
    expect(onClose).not.toHaveBeenCalled()
  })
})
