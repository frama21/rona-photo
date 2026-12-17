/** Small Develop hooks: editor shortcuts, the sliding indicator, crop source size, panel warm-up, masking and histogram. */
import { afterEach, beforeEach, describe, expect, it, mock, vi } from "bun:test"
import { act, cleanup, render, renderHook } from "@testing-library/react"
import { useRef } from "react"
import { MAX_ZOOM, MIN_ZOOM } from "@/app/config"
import { useAppStore } from "@/app/stores"
import { emit } from "@/shared/events"
import { stubGlobal, unstubAllGlobals } from "@/test/globals"
import { resetStore } from "../../../../../test/store-test-utils"
import { useDevelopUiStore, useEditorStore } from "../../../stores"
import { setHistogram } from "../../../services"
import {
  useActiveIndicator,
  useCropSource,
  useDevelopShortcuts,
  useEditorEvents,
  useHistogram,
  useMaskingPanelOpen,
  useWarmPanels
} from "../../../hooks"
import type { HistogramData } from "@/core/render"

const ed = () => useEditorStore.getState()

beforeEach(() => {
  resetStore(["a", "b"])
  useEditorStore.setState(useEditorStore.getInitialState(), true)
  useDevelopUiStore.setState(useDevelopUiStore.getInitialState(), true)
})
afterEach(() => {
  cleanup()
  unstubAllGlobals()
})

describe("useDevelopShortcuts", () => {
  const press = (action: Parameters<typeof emit<"shortcut">>[1]["action"]) => emit("shortcut", { action })

  it("zooms out from fit and from a zoomed view, within the limits, and fits again", () => {
    renderHook(() => useDevelopShortcuts())
    press("zoomOut")
    expect(ed().zoom).toBeCloseTo(0.8)
    ed().setZoom(2)
    press("zoomOut")
    expect(ed().zoom).toBeCloseTo(1.6)
    ed().setZoom(MIN_ZOOM)
    press("zoomOut")
    expect(ed().zoom).toBe(MIN_ZOOM)
    ed().setZoom(MAX_ZOOM)
    press("zoomIn")
    expect(ed().zoom).toBe(MAX_ZOOM)
    press("zoomFit")
    expect(ed().zoom).toBe(0)
  })

  it.each([
    ["spotTool", "heal"],
    ["redEyeTool", "redeye"],
    ["brushTool", "brush"],
    ["linearTool", "linear"],
    ["radialTool", "radial"]
  ] as const)("%s picks the %s tool", (action, tool) => {
    renderHook(() => useDevelopShortcuts())
    press(action)
    expect(ed().activeTool).toBe(tool)
  })

  it("undoes and redoes the edit of the open photo", () => {
    renderHook(() => useDevelopShortcuts())
    ed().openInEditor("a")
    ed().setAdjustment("exposure", 1)
    ed().commitHistory("Exposure")
    expect(ed().editSettings.exposure).toBe(1)
    press("undo")
    expect(ed().editSettings.exposure).toBe(0)
    press("redo")
    expect(ed().editSettings.exposure).toBe(1)
  })
})

describe("useEditorEvents", () => {
  it("reopens the editor when the photo it shows was replaced, and ignores other photos", () => {
    renderHook(() => useEditorEvents())
    ed().openInEditor("a")
    useEditorStore.setState(s => void (s.editSettings.exposure = 2)) // not written back to the photo's record
    emit("image-replaced", { id: "b" })
    expect(ed().editSettings.exposure).toBe(2)
    emit("image-replaced", { id: "a" })
    expect(ed().editSettings.exposure).toBe(0)
  })
})

describe("useActiveIndicator", () => {
  /** A row of two buttons whose measured position the test controls; the second one is pressed. */
  function Row({ active }: { active: string }) {
    const ref = useRef<HTMLDivElement>(null)
    const box = useActiveIndicator(ref, active)
    return (
      <div ref={ref} data-testid="row" data-box={box ? `${box.left}:${box.width}` : "none"}>
        <button id="one" aria-pressed={active === "one"} />
        <button id="two" aria-pressed={active === "two"} />
      </div>
    )
  }
  const place = (id: string, left: number, width: number) => {
    const el = document.getElementById(id)!
    Object.defineProperty(el, "offsetLeft", { configurable: true, value: left })
    Object.defineProperty(el, "offsetWidth", { configurable: true, value: width })
  }

  it("reports where the pressed item sits, follows a change of the pressed item, and null without one", () => {
    const view = render(<Row active="none" />)
    const row = () => view.getByTestId("row").getAttribute("data-box")
    expect(row()).toBe("none")
    place("one", 4, 30)
    place("two", 40, 50)
    view.rerender(<Row active="two" />)
    expect(row()).toBe("40:50")
    view.rerender(<Row active="one" />)
    expect(row()).toBe("4:30")
    view.rerender(<Row active="none" />)
    expect(row()).toBe("none")
  })

  it("re-measures when the row is resized", () => {
    let notify: (() => void) | undefined
    let disconnected = false
    stubGlobal(
      "ResizeObserver",
      class {
        constructor(cb: () => void) {
          notify = cb
        }
        observe() {}
        disconnect() {
          disconnected = true
        }
      }
    )
    const view = render(<Row active="two" />)
    place("two", 10, 20)
    act(() => notify?.())
    expect(view.getByTestId("row").getAttribute("data-box")).toBe("10:20")
    // Measuring again with the same position keeps the same box
    act(() => notify?.())
    expect(view.getByTestId("row").getAttribute("data-box")).toBe("10:20")
    view.unmount()
    expect(disconnected).toBe(true)
  })

  it("does nothing while the row is not mounted", () => {
    const { result } = renderHook(() => useActiveIndicator({ current: null }, "x"))
    expect(result.current).toBeNull()
  })
})

describe("useCropSource", () => {
  const setSize = (id: string, width: number, height: number) =>
    useAppStore.setState(s => {
      s.catalog.images.find(i => i.id === id)!.dimensions = { width, height }
    })

  it("gives a default frame until a photo with a size is open", () => {
    resetStore([])
    expect(renderHook(() => useCropSource()).result.current).toEqual({ width: 3000, height: 2000 })
  })

  it("gives the size of the edited photo, swapped after a quarter turn", () => {
    setSize("a", 6000, 4000)
    ed().openInEditor("a")
    const { result } = renderHook(() => useCropSource())
    expect(result.current).toEqual({ width: 6000, height: 4000 })
    act(() => ed().setAdjustment("geometry.rotate90", 90))
    expect(result.current).toEqual({ width: 4000, height: 6000 })
  })

  it("falls back to the active photo when none is being edited", () => {
    setSize("b", 800, 600)
    useAppStore.getState().catalog.selectImage("b")
    expect(renderHook(() => useCropSource()).result.current).toEqual({ width: 800, height: 600 })
  })
})

describe("useMaskingPanelOpen", () => {
  it("is true when the Masking section is the open panel or the mobile masks sheet is up", () => {
    const { result } = renderHook(() => useMaskingPanelOpen())
    expect(result.current).toBe(false)
    act(() => useAppStore.getState().ui.setOpenPanels(["masking"]))
    expect(result.current).toBe(true)
    act(() => useAppStore.getState().ui.setOpenPanels(["light"]))
    expect(result.current).toBe(false)
    act(() => useDevelopUiStore.getState().setMobileBottomSheet("masks"))
    expect(result.current).toBe(true)
  })
})

describe("useHistogram", () => {
  it("re-renders with each new histogram, and drops back to null", () => {
    const { result } = renderHook(() => useHistogram())
    expect(result.current).toBeNull()
    const data = { maxCount: 5 } as HistogramData
    act(() => setHistogram(data))
    expect(result.current).toBe(data)
    act(() => setHistogram(null))
    expect(result.current).toBeNull()
  })
})

describe("useWarmPanels", () => {
  it("fetches the panel chunks once idle, and not at all when prefetching would be guessing", async () => {
    const presets = vi.fn()
    const ai = vi.fn()
    mock.module("@/features/develop/components/presets", () => (presets(), {}))
    mock.module("@/features/develop/components/ai-enhance", () => (ai(), {}))
    let idle: (() => void) | undefined
    stubGlobal("requestIdleCallback", (fn: () => void) => (idle = fn) && 1)
    stubGlobal("cancelIdleCallback", () => undefined)
    stubGlobal("navigator", { ...navigator, connection: { saveData: true } })
    renderHook(() => useWarmPanels())
    expect(idle).toBeUndefined()
    cleanup()
    stubGlobal("navigator", { hardwareConcurrency: 16, deviceMemory: 16, connection: { saveData: false } })
    renderHook(() => useWarmPanels())
    expect(idle).toBeDefined()
    expect(presets).not.toHaveBeenCalled()
    idle!()
    await new Promise(r => setTimeout(r, 0))
    expect(presets).toHaveBeenCalledTimes(1)
    expect(ai).toHaveBeenCalledTimes(1)
  })
})
