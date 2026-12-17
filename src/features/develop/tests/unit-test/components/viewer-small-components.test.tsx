/** Small pieces of the Develop viewer: the unsupported-file card, the zoom tiles overlay, and the canvas toolbar. */
import { afterEach, beforeEach, describe, expect, it } from "bun:test"
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react"
import { makeImageRecord } from "@/test/factories"
import { resetStore } from "../../../../../test/store-test-utils"
import { MAX_ZOOM } from "@/app/config"
import { useAppStore } from "@/app/stores"
import { useEditorStore } from "../../../stores"
import { UnsupportedCard } from "../../../components/viewer/components/UnsupportedCard"
import { ZoomControls } from "../../../components/viewer/components/ZoomControls"
import { ZoomTilesOverlay } from "../../../components/viewer/components/ZoomTilesOverlay"

const ed = () => useEditorStore.getState()

beforeEach(() => {
  resetStore(["a"])
  useEditorStore.setState(useEditorStore.getInitialState(), true)
  ed().openInEditor("a")
})
afterEach(cleanup)

describe("UnsupportedCard", () => {
  it("shows the file name, its extension, and why a plain image cannot be shown", () => {
    render(<UnsupportedCard image={makeImageRecord("a", { fileName: "scan.heic" })} />)
    expect(screen.getByText("HEIC")).toBeInTheDocument()
    expect(screen.getByText("scan.heic")).toBeInTheDocument()
    expect(screen.getByText("Format not supported by this browser")).toBeInTheDocument()
  })

  it("explains an undecodable RAW file", () => {
    render(<UnsupportedCard image={makeImageRecord("a", { fileName: "IMG_1.CR3", isRaw: true })} />)
    expect(screen.getByText("This RAW file could not be decoded (unsupported compression?)")).toBeInTheDocument()
  })

  it("prefers the decoder's own message", () => {
    render(
      <UnsupportedCard
        image={makeImageRecord("a", { fileName: "x.dng", isRaw: true, decodeError: "Bad header" })}
      />
    )
    expect(screen.getByText("Bad header")).toBeInTheDocument()
    expect(screen.queryByText(/could not be decoded/)).toBeNull()
  })

  it("names a file without an extension by the whole name", () => {
    render(<UnsupportedCard image={makeImageRecord("a", { fileName: "README" })} />)
    expect(screen.getAllByText("README")).toHaveLength(2)
  })
})

describe("ZoomTilesOverlay", () => {
  const view = (shown: boolean) => ({
    overlayRef: { current: null },
    box: { left: 10, top: 20, width: 300, height: 200 },
    shown,
    previewDetail: false
  })

  it("covers just the visible part of the frame and takes no pointer events", () => {
    const { container } = render(<ZoomTilesOverlay {...view(true)} />)
    const canvas = container.querySelector("canvas")!
    expect(canvas.style.cssText).toContain("left: 10px")
    expect(canvas.style.width).toBe("300px")
    expect(canvas.style.height).toBe("200px")
    expect(canvas.getAttribute("aria-hidden")).toBe("true")
    expect(canvas.className).toContain("pointer-events-none")
  })

  it("is transparent until the tiles of the current edit are ready, and hands out its canvas", () => {
    const ref = { current: null as HTMLCanvasElement | null }
    const { container, rerender } = render(<ZoomTilesOverlay {...view(false)} overlayRef={ref} />)
    expect(container.querySelector("canvas")!.style.opacity).toBe("0")
    expect(ref.current === container.querySelector("canvas")).toBe(true)
    rerender(<ZoomTilesOverlay {...view(true)} overlayRef={ref} />)
    expect(container.querySelector("canvas")!.style.opacity).toBe("1")
  })
})

describe("ZoomControls", () => {
  it("shows the zoom as a percentage in the button, and keeps it in the accessible name", () => {
    render(<ZoomControls displayScale={0.456} isFit />)
    const percent = screen.getByRole("button", { name: "46%, Zoom to 100%" })
    expect(percent.textContent).toBe("46%")
  })

  it("steps the zoom out and in by a quarter from the shown scale", () => {
    render(<ZoomControls displayScale={1} isFit={false} />)
    fireEvent.click(screen.getByRole("button", { name: "Zoom in" }))
    expect(ed().zoom).toBeCloseTo(1.25)
    fireEvent.click(screen.getByRole("button", { name: "Zoom out" }))
    expect(ed().zoom).toBeCloseTo(0.8)
  })

  it("jumps to 100% and back to fit, recentring the view", () => {
    render(<ZoomControls displayScale={0.5} isFit />)
    fireEvent.click(screen.getByRole("button", { name: "46%, Zoom to 100%".replace("46", "50") }))
    expect(ed().zoom).toBe(1)
    act(() => ed().setPan({ x: 40, y: 40 }))
    fireEvent.click(screen.getByRole("button", { name: "Fit to screen" }))
    expect(ed().zoom).toBe(0)
    expect(ed().pan).toEqual({ x: 0, y: 0 })
  })

  it("never zooms in past the maximum", () => {
    render(<ZoomControls displayScale={MAX_ZOOM} isFit={false} />)
    fireEvent.click(screen.getByRole("button", { name: "Zoom in" }))
    expect(ed().zoom).toBe(MAX_ZOOM)
  })

  it("toggles Before / After from the toolbar", () => {
    render(<ZoomControls displayScale={1} isFit />)
    const toggle = screen.getByRole("button", { name: "Before / After" })
    expect(toggle.getAttribute("aria-pressed")).toBe("false")
    fireEvent.click(toggle)
    expect(ed().beforeAfter).toBe(true)
    expect(toggle.getAttribute("aria-pressed")).toBe("true")
  })

  it("moves clear of the floating panel when the right panel floats", () => {
    const { container } = render(<ZoomControls displayScale={1} isFit />)
    const bar = container.firstElementChild!
    expect(bar.className).not.toContain("md:right-[calc(17.5rem+0.75rem)]")
    act(() => useAppStore.setState(s => void (s.ui.rightPanelFloating = true)))
    expect(bar.className).toContain("md:right-[calc(17.5rem+0.75rem)]")
  })
})
