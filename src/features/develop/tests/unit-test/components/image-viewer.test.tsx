/** The Develop image viewer composed from its real hooks and overlays: stage, notices, tools, quick-rating menu. */
import { describe, it, expect, vi, beforeEach, afterEach } from "bun:test"
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react"
import { mockModule } from "@/test/mock-module"
import { resetStore } from "@/test/store-test-utils"
import { stubGlobal, unstubAllGlobals } from "@/test/globals"
import { makeImageRecord } from "@/test/factories"
import { useAppStore } from "@/app/stores"
import type { PipelineState } from "@/features/develop/types"
import { useDevelopUiStore, useEditorStore, useGuideUprightStore } from "../../../stores"
import { ImageViewer } from "../../../components/viewer/components/ImageViewer"

// The placeholder asks the storage for the photo's thumbnail: none is stored here.
await mockModule("@/core/storage/services/storage.service", (real: { storage: object }) => ({
  storage: { ...real.storage, assetUrl: async () => null, watchAsset: () => () => undefined }
}))

/** A ResizeObserver the test fires by hand with a real width and height. */
const observers = new Set<{ cb: (e: unknown[]) => void; el: Element }>()
class FakeRO {
  private readonly entry = { el: null as unknown as Element, cb: null as unknown as (e: unknown[]) => void }
  constructor(cb: (e: unknown[]) => void) {
    this.entry.cb = cb
  }
  observe(el: Element) {
    this.entry.el = el
    observers.add(this.entry)
  }
  unobserve() {}
  disconnect() {
    observers.delete(this.entry)
  }
}
const resizeStage = (width: number, height: number) =>
  act(() => observers.forEach(o => o.cb([{ target: o.el, contentRect: { width, height } }])))

const retry = vi.fn()
const canvasRef = vi.fn()
const pipeline = (over: Partial<PipelineState> = {}): PipelineState => ({
  canvasRef,
  outputSize: { width: 1200, height: 800 },
  loading: false,
  failed: false,
  retry,
  refining: false,
  gpuAvailable: true,
  activeBackend: "webgl2" as never,
  ...over
})

beforeEach(() => {
  resetStore(["a"])
  useEditorStore.setState(useEditorStore.getInitialState(), true)
  useDevelopUiStore.setState(useDevelopUiStore.getInitialState(), true)
  useGuideUprightStore.getState().setSegments([])
  useEditorStore.getState().openInEditor("a")
  stubGlobal("ResizeObserver", FakeRO)
  retry.mockClear()
  canvasRef.mockClear()
})
afterEach(() => {
  cleanup()
  unstubAllGlobals()
  observers.clear()
})

const image = () => useAppStore.getState().catalog.images[0]
const editor = () => useEditorStore.getState()
const stage = () => screen.getByRole("application", { name: "Image viewer" })

function viewer(over: Partial<PipelineState> = {}, img = image()) {
  const view = render(<ImageViewer image={img} pipeline={pipeline(over)} />)
  resizeStage(600, 400)
  return view
}

describe("stage", () => {
  it("is a labelled application whose description tells what the canvas shows", () => {
    viewer()
    const desc = document.getElementById(stage().getAttribute("aria-describedby") as string)
    expect(desc?.textContent).toContain("6000 × 4000 px")
    expect(desc?.textContent).toContain("No edits.")
    expect(desc?.textContent).toContain("Showing the edited version.")
  })

  it("counts edited panels and masks, and says so when the original is shown", () => {
    editor().addMask("radial")
    editor().setAdjustment("exposure", 1)
    editor().commitHistory("x")
    editor().setActiveTool("none")
    editor().setBeforeAfter(true)
    viewer()
    const desc = document.getElementById(stage().getAttribute("aria-describedby") as string)
    expect(desc?.textContent).toMatch(/2 edits applied\./)
    expect(desc?.textContent).toContain("Showing the original.")
    expect(screen.getByText("BEFORE")).toBeTruthy()
  })

  it("fits the photo into the stage, positions it by the pan and hands the canvas to the pipeline", () => {
    const { container } = viewer()
    const wrapper = container.querySelector("canvas")?.closest("div.relative") as HTMLElement
    // 1200 x 800 into 600 x 400: scale 0.5
    expect([wrapper.style.width, wrapper.style.height]).toEqual(["600px", "400px"])
    expect(wrapper.style.visibility).toBe("visible")
    expect(canvasRef).toHaveBeenCalledWith(container.querySelector("canvas"))
    act(() => editor().setPan({ x: 12, y: -7 }))
    expect(wrapper.style.transform).toContain("translate(12px, -7px)")
  })

  it("keeps the photo hidden until the pipeline has an output size", () => {
    const { container } = viewer({ outputSize: { width: 0, height: 0 } })
    const wrapper = container.querySelector("canvas")?.closest("div.relative") as HTMLElement
    expect(wrapper.style.visibility).toBe("hidden")
  })

  it("shows the grab cursor with no tool, Space adds the pan layer, and a tool takes the cursor back", () => {
    const { container } = viewer()
    expect(stage().className).toContain("cursor-grab")
    act(() => void fireEvent.keyDown(window, { code: "Space", key: " " }))
    expect(container.querySelector("div.cursor-grab[aria-hidden=true]")).not.toBeNull()
    act(() => void fireEvent.keyUp(window, { code: "Space", key: " " }))
    expect(container.querySelector("div.cursor-grab[aria-hidden=true]")).toBeNull()
    act(() => editor().setActiveTool("heal"))
    expect(stage().className).toContain("cursor-crosshair")
    expect(stage().className).not.toContain("cursor-grab")
    act(() => editor().setActiveTool("brush"))
    expect(stage().className).not.toContain("cursor-crosshair")
  })

  it("Escape leaves the active tool", () => {
    editor().setActiveTool("heal")
    viewer()
    act(() => void fireEvent.keyDown(window, { key: "Escape" }))
    expect(editor().activeTool).toBe("none")
  })
})

describe("GPU notice", () => {
  it("warns about the CPU preview until it is dismissed", () => {
    viewer({ gpuAvailable: false })
    expect(screen.getByText("GPU unavailable — reduced-quality CPU preview")).toBeTruthy()
    fireEvent.click(screen.getByRole("button", { name: "Dismiss GPU notice" }))
    expect(screen.queryByText("GPU unavailable — reduced-quality CPU preview")).toBeNull()
  })

  it("says nothing when the GPU is there", () => {
    viewer()
    expect(screen.queryByText("GPU unavailable — reduced-quality CPU preview")).toBeNull()
  })
})

describe("unsupported photo", () => {
  it("shows the card instead of the canvas and offers no navigation", () => {
    editor().setBeforeAfter(true)
    const unsupported = makeImageRecord("u", { unsupported: true, fileName: "x.heic" })
    const { container } = viewer({}, unsupported)
    expect(screen.getByText("HEIC")).toBeTruthy()
    expect(container.querySelector("canvas")).toBeNull()
    expect(screen.queryByText("BEFORE")).toBeNull()
    expect(screen.queryByRole("button", { name: "Next photo", hidden: true })).toBeNull()
  })
})

describe("open state notes", () => {
  it("shows the loading note while the photo opens", () => {
    viewer({ loading: true })
    expect(screen.getByRole("status").textContent).toContain("Loading image…")
  })

  it("shows the RAW preview note from the camera preview and Refining for the interim render", () => {
    useDevelopUiStore.setState({ rawPreview: "jpeg" } as never)
    const { unmount } = viewer()
    expect(screen.getByRole("status").textContent).toContain("Preview — loading the RAW…")
    unmount()
    useDevelopUiStore.setState({ rawPreview: "interim" } as never)
    viewer()
    expect(screen.getByRole("status").textContent).toContain("Refining…")
  })

  it("a failed open shows the alert with Retry instead of the status", () => {
    viewer({ failed: true, loading: true })
    expect(screen.queryByRole("status")).toBeNull()
    fireEvent.click(screen.getByRole("button", { name: "Retry" }))
    expect(retry).toHaveBeenCalledTimes(1)
  })

  it("a photo missing from the folder says so in the failure note", () => {
    viewer({ failed: true }, { ...image(), missing: true })
    expect(screen.getByRole("alert").textContent).toContain("Original file not found")
  })
})

describe("tool overlays", () => {
  it("crop: overlay and toolbar appear, and a straighten angle spins the canvas", () => {
    editor().setActiveTool("crop")
    editor().setAdjustment("crop.angle", 5)
    const { container } = viewer()
    expect(screen.getByRole("button", { name: "Resize crop, top edge" })).toBeTruthy()
    expect(screen.getByRole("combobox", { name: "Crop aspect ratio" })).toBeTruthy()
    expect((container.querySelector("canvas") as HTMLElement).style.transform).toBe("rotate(5deg)")
  })

  it("crop without an output shows neither overlay nor toolbar", () => {
    editor().setActiveTool("crop")
    viewer({ outputSize: { width: 0, height: 0 } })
    expect(screen.queryByRole("button", { name: "Resize crop, top edge" })).toBeNull()
    expect(screen.queryByRole("combobox", { name: "Crop aspect ratio" })).toBeNull()
  })

  it("leaving the crop tool refits the view", () => {
    editor().setActiveTool("crop")
    viewer()
    act(() => {
      editor().setZoom(2)
      editor().setPan({ x: 40, y: 40 })
      editor().setActiveTool("none")
    })
    expect(editor().zoom).toBe(0)
    expect(editor().pan).toEqual({ x: 0, y: 0 })
  })

  it("guided upright: drawing surface and toolbar", () => {
    editor().setActiveTool("guided-upright")
    viewer()
    expect(screen.getByText("Draw 2–4 lines along vertical or horizontal features")).toBeTruthy()
    expect(screen.getByRole("button", { name: "Apply" })).toBeTruthy()
  })

  it("heal: the retouch overlay takes the canvas", () => {
    editor().setActiveTool("heal")
    const { container } = viewer()
    expect(container.querySelector("svg[role=presentation].cursor-crosshair")).not.toBeNull()
  })

  it("mask gizmos appear only while the masking panel is open", () => {
    editor().addMask("linear")
    const { container } = viewer()
    expect(container.querySelector("svg[role=presentation]")).toBeNull()
    act(() => useAppStore.getState().ui.setOpenPanels(["masking"]))
    expect(container.querySelector("svg[role=presentation]")).not.toBeNull()
    expect(screen.getByRole("button", { name: "Gradient start point" })).toBeTruthy()
  })

  it("mask gizmos give way to the crop overlay", () => {
    useAppStore.getState().ui.setOpenPanels(["masking"])
    editor().addMask("linear")
    editor().setActiveTool("crop")
    const { container } = viewer()
    expect(screen.getByRole("button", { name: "Resize crop, top edge" })).toBeTruthy()
    expect(screen.queryByRole("button", { name: "Gradient start point" })).toBeNull()
    expect(container.querySelectorAll("svg[role=presentation]")).toHaveLength(0)
  })
})

describe("photo controls and quick rating", () => {
  it("the rate button opens the quick-rating menu, which Escape closes", () => {
    viewer()
    expect(screen.queryByRole("group", { name: "Quick rating" })).toBeNull()
    fireEvent.click(screen.getByRole("button", { name: "Rate, label and flag", hidden: true }))
    expect(screen.getByRole("group", { name: "Quick rating" })).toBeTruthy()
    fireEvent.keyDown(window, { key: "Escape" })
    expect(screen.queryByRole("group", { name: "Quick rating" })).toBeNull()
  })

  it("the quick-rating menu stays closed while a tool is active", () => {
    editor().setActiveTool("heal")
    viewer()
    fireEvent.click(screen.getByRole("button", { name: "Rate, label and flag", hidden: true }))
    expect(screen.queryByRole("group", { name: "Quick rating" })).toBeNull()
  })

  it("the zoom controls sit next to them", () => {
    viewer()
    expect(screen.getByRole("button", { name: /Zoom in/, hidden: true })).toBeTruthy()
  })
})
