/** Overlay compare: an opacity slider for the top photo, or a draggable split divider, with a keyboard path. */
import { afterEach, beforeEach, describe, expect, it, vi } from "bun:test"
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react"
import { mockModule } from "@/test/mock-module"
import { stubGetter, unstubAllGlobals } from "@/test/globals"
import { makeImageRecord } from "@/test/factories"

const urls = new Map<string, string>()
await mockModule("@/shared/services/catalog", async real => ({
  ...real,
  useThumbnail: (image: { id: string }, variant: string) => urls.get(`${image.id}:${variant}`) ?? null
}))

import { OverlayCompare } from "../../../components/compare/OverlayCompare"
import { clampPercent } from "../../../components/compare/helpers"

const base = makeImageRecord("base", { fileName: "base.jpg" })
const top = makeImageRecord("top", { fileName: "top.jpg" })

beforeEach(() => {
  vi.useFakeTimers()
  vi.spyOn(window, "requestAnimationFrame").mockImplementation(
    cb => setTimeout(() => cb(0), 16) as unknown as number
  )
  vi.spyOn(window, "cancelAnimationFrame").mockImplementation(id => clearTimeout(id))
})
afterEach(() => {
  cleanup()
  urls.clear()
  unstubAllGlobals()
  vi.useRealTimers()
  vi.restoreAllMocks()
})

const frame = () => act(() => void vi.advanceTimersByTime(20))
const handle = () => screen.getByRole("slider", { name: "Overlay split position" })
const enterSwipe = () => fireEvent.click(screen.getByRole("button", { name: "Toggle split swipe mode" }))
const press = (el: HTMLElement, key: string, shiftKey = false) => {
  fireEvent.keyDown(el, { key, shiftKey })
  fireEvent.keyUp(el, { key })
  frame()
}

describe("clampPercent", () => {
  it("keeps a percentage within 0 to 100", () => {
    expect([clampPercent(-5), clampPercent(42), clampPercent(130)]).toEqual([0, 42, 100])
  })
})

describe("OverlayCompare opacity mode", () => {
  it("stacks both photos, labelled base and top, with the top at half opacity", () => {
    urls.set("base:lg", "blob:base")
    urls.set("top:md", "blob:top") // the large preview is not ready: the medium one stands in
    render(<OverlayCompare base={base} top={top} />)
    expect(screen.getByRole("img", { name: "base.jpg" }).getAttribute("src")).toBe("blob:base")
    const topImg = screen.getByRole("img", { name: "top.jpg" })
    expect(topImg.getAttribute("src")).toBe("blob:top")
    expect(topImg.parentElement!.style.opacity).toBe("0.5")
    expect(screen.getByText("Base: base.jpg")).toBeInTheDocument()
    expect(screen.getByText("Top: top.jpg")).toBeInTheDocument()
    expect(screen.getByText("50%")).toBeInTheDocument()
    expect(screen.queryByRole("slider", { name: "Overlay split position" })).toBeNull()
  })

  it("shows a skeleton until a preview is ready", () => {
    const { container } = render(<OverlayCompare base={base} top={top} />)
    expect(screen.queryByRole("img")).toBeNull()
    expect(container.querySelectorAll(".animate-shimmer").length).toBeGreaterThan(0)
  })

  it("the opacity slider changes the readout and the top photo's opacity", () => {
    urls.set("top:lg", "blob:top")
    render(<OverlayCompare base={base} top={top} />)
    const opacity = screen.getByRole("slider", { name: "Opacity" })
    press(opacity, "ArrowRight")
    expect(screen.getByText("51%")).toBeInTheDocument()
    expect(screen.getByRole("img", { name: "top.jpg" }).parentElement!.style.opacity).toBe("0.51")
    press(opacity, "Home")
    expect(screen.getByText("0%")).toBeInTheDocument()
  })

  it("marks a photo that cannot be decoded, with the reason on hover", () => {
    const broken = makeImageRecord("top", { fileName: "top.jpg", unsupported: true, decodeError: "bad header" })
    render(<OverlayCompare base={base} top={broken} />)
    const note = screen.getByText("Preview unavailable — top.jpg")
    expect(note.parentElement!.getAttribute("title")).toBe("bad header")
    expect(screen.queryByRole("img", { name: "top.jpg" })).toBeNull()
  })
})

describe("OverlayCompare split mode", () => {
  it("swaps the labels, disables opacity and shows the divider at 50%", () => {
    urls.set("top:lg", "blob:top")
    render(<OverlayCompare base={base} top={top} />)
    enterSwipe()
    expect(screen.getByText("Left: top.jpg")).toBeInTheDocument()
    expect(screen.getByText("Right: base.jpg")).toBeInTheDocument()
    expect(screen.getByText("Drag the divider to reveal each photo")).toBeInTheDocument()
    expect(screen.getByRole("slider", { name: "Opacity" }).getAttribute("aria-disabled")).toBe("true")
    expect(handle().getAttribute("aria-valuenow")).toBe("50")
    expect(handle().getAttribute("aria-valuetext")).toBe("50%")
    expect(screen.getByRole("img", { name: "top.jpg" }).parentElement!.style.clipPath).toBe("inset(0 50% 0 0)")
  })

  it("leaves split mode again", () => {
    render(<OverlayCompare base={base} top={top} />)
    enterSwipe()
    enterSwipe()
    expect(screen.queryByRole("slider", { name: "Overlay split position" })).toBeNull()
    expect(screen.getByText("Base: base.jpg")).toBeInTheDocument()
  })

  it("moves with the arrow keys, ten at a time with Shift, and Home/End jump to the edges", () => {
    urls.set("top:lg", "blob:top")
    render(<OverlayCompare base={base} top={top} />)
    enterSwipe()
    const keys: Array<[string, boolean, string]> = [
      ["ArrowRight", false, "52"],
      ["ArrowUp", false, "54"],
      ["ArrowLeft", false, "52"],
      ["ArrowDown", false, "50"],
      ["ArrowRight", true, "60"],
      ["ArrowLeft", true, "50"],
      ["Home", false, "0"],
      ["ArrowLeft", false, "0"],
      ["End", false, "100"],
      ["ArrowRight", false, "100"]
    ]
    for (const [key, shift, expected] of keys) {
      fireEvent.keyDown(handle(), { key, shiftKey: shift })
      expect(handle().getAttribute("aria-valuenow")).toBe(expected)
    }
    expect(screen.getByRole("img", { name: "top.jpg" }).parentElement!.style.clipPath).toBe("inset(0 0% 0 0)")
  })

  it("lets other keys through untouched", () => {
    render(<OverlayCompare base={base} top={top} />)
    enterSwipe()
    const notCancelled = fireEvent.keyDown(handle(), { key: "a" })
    expect(notCancelled).toBe(true)
    expect(handle().getAttribute("aria-valuenow")).toBe("50")
    expect(fireEvent.keyDown(handle(), { key: "Home" })).toBe(false) // handled keys are consumed
  })

  describe("pointer", () => {
    let captured: boolean
    beforeEach(() => {
      captured = false
      stubGetter(Element.prototype, "setPointerCapture", () => () => void (captured = true))
      stubGetter(Element.prototype, "releasePointerCapture", () => () => void (captured = false))
      stubGetter(Element.prototype, "hasPointerCapture", () => () => captured)
    })
    const frameRect = (width: number) =>
      stubGetter(HTMLElement.prototype, "getBoundingClientRect", () => () => ({ left: 100, width }))

    it("jumps to the pointer on press and follows it while captured", () => {
      frameRect(400)
      render(<OverlayCompare base={base} top={top} />)
      enterSwipe()
      fireEvent.pointerDown(handle(), { pointerId: 1, clientX: 200 })
      expect(captured).toBe(true)
      expect(handle().getAttribute("aria-valuenow")).toBe("25")
      fireEvent.pointerMove(handle(), { pointerId: 1, clientX: 400 })
      expect(handle().getAttribute("aria-valuenow")).toBe("75")
      fireEvent.pointerMove(handle(), { pointerId: 1, clientX: 900 })
      expect(handle().getAttribute("aria-valuenow")).toBe("100")
      fireEvent.pointerMove(handle(), { pointerId: 1, clientX: 0 })
      expect(handle().getAttribute("aria-valuenow")).toBe("0")
    })

    it("ignores a move when the pointer is not captured", () => {
      frameRect(400)
      render(<OverlayCompare base={base} top={top} />)
      enterSwipe()
      fireEvent.pointerMove(handle(), { pointerId: 1, clientX: 400 })
      expect(handle().getAttribute("aria-valuenow")).toBe("50")
    })

    it("does nothing while the frame has no width", () => {
      frameRect(0)
      render(<OverlayCompare base={base} top={top} />)
      enterSwipe()
      fireEvent.pointerDown(handle(), { pointerId: 1, clientX: 200 })
      expect(handle().getAttribute("aria-valuenow")).toBe("50")
    })
  })
})
