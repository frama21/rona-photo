/** Small pure helpers, constants and the Curve reset hook of the Develop edit panel. */
import { afterEach, beforeEach, describe, expect, it, vi } from "bun:test"
import { act, cleanup, renderHook } from "@testing-library/react"
import { mockModule } from "@/test/mock-module"
import { resetStore } from "@/test/store-test-utils"
import { makeImageRecord } from "@/test/factories"
import { useAppStore } from "@/app/stores"
import { createDefaultToneCurve } from "@/core/entities/edit-settings"

const bitmap = { width: 800, height: 600 } as ImageBitmap
const loadEditBitmap = vi.fn(async (..._a: unknown[]) => bitmap as ImageBitmap | null)
const samplePixels = vi.fn((..._a: unknown[]) => ({ width: 1, height: 1 }) as unknown as ImageData)
await mockModule("@/shared/services/catalog", real => ({
  ...real,
  loadEditBitmap: (...a: unknown[]) => loadEditBitmap(...a)
}))
await mockModule("@/core/render", real => ({ ...real, samplePixels: (...a: unknown[]) => samplePixels(...a) }))

const { asShotWbDisplays } = await import("../../../helpers/color-panel.helpers")
const { isEditTool } = await import("../../../helpers/edit-tools.helpers")
const { sampleForUpright } = await import("../../../helpers/geometry-panel.helpers")
const { sampleActiveImageData } = await import("../../../helpers/sample-image-data.helpers")
const { capitalize } = await import("../../../helpers/hsl-panel.helpers")
const { isSpotTool, commitSpots } = await import("../../../helpers/mobile-retouch-panel.helpers")
const { isToolPanel, panelLabel } = await import("../../../helpers/panel-registry.helpers")
const { profileLabelKey } = await import("../../../helpers/profile-selector.helpers")
const { curvePath, toLevel } = await import("../../../helpers/tone-curve-editor.helpers")
const { useCurveReset } = await import("../../../hooks/useCurveReset")
const { useEditorStore } = await import("../../../../../stores")
const { t } = await import("@/shared/i18n")

const drawImage = vi.fn()
const realGetContext = HTMLCanvasElement.prototype.getContext

beforeEach(() => {
  resetStore(["a"])
  useEditorStore.setState(useEditorStore.getInitialState(), true)
  loadEditBitmap.mockClear()
  loadEditBitmap.mockImplementation(async () => bitmap)
  samplePixels.mockClear()
  drawImage.mockClear()
  HTMLCanvasElement.prototype.getContext = (() => ({ drawImage })) as never
})
afterEach(() => {
  cleanup()
  HTMLCanvasElement.prototype.getContext = realGetContext
})

describe("asShotWbDisplays", () => {
  it("shows the as-shot Kelvin for the neutral stored temp and round-trips Kelvin through the stored value", () => {
    const { temp } = asShotWbDisplays({ kelvin: 5500, tint: 0 })
    expect(temp.toDisplay(5500)).toBe(5500)
    expect(temp.fromDisplay(temp.toDisplay(7000))).toBeCloseTo(7000, -2)
    expect(temp.min).toBeLessThan(temp.max)
  })

  it("shifts tint around the file's as-shot tint and clamps what is stored to +-150", () => {
    const { tint } = asShotWbDisplays({ kelvin: 5000, tint: 10 })
    expect(tint.toDisplay(5)).toBe(15)
    expect(tint.fromDisplay(40)).toBe(30)
    expect(tint.fromDisplay(1000)).toBe(150)
    expect(tint.fromDisplay(-1000)).toBe(-150)
    expect([tint.min, tint.max]).toEqual([-140, 160])
  })
})

describe("panel id helpers", () => {
  it("knows the mobile Edit tools", () => {
    expect(isEditTool("retouch")).toBe(true)
    expect(isEditTool("masking")).toBe(false)
  })

  it("knows the tool panels and labels a panel in the active language, falling back to the id", () => {
    expect(isToolPanel("crop")).toBe(true)
    expect(isToolPanel("light")).toBe(false)
    expect(panelLabel(t, "light")).toBe("Light")
    expect(panelLabel(t, "nope")).toBe("nope")
  })

  it("capitalises only the first letter", () => {
    expect(capitalize("magenta")).toBe("Magenta")
    expect(capitalize("")).toBe("")
  })

  it("names the default profile as matched only when the photo has a colour match", () => {
    expect(profileLabelKey("rona-color", undefined)).toBe("develop.profile.rona-color")
    expect(profileLabelKey("rona-color", { camera: "x" } as never)).toBe("develop.profile.rona-color-matched")
    expect(profileLabelKey("linear", { camera: "x" } as never)).toBe("develop.profile.linear")
  })
})

describe("spot tools", () => {
  it("tells Healing tools from the others", () => {
    expect(isSpotTool("clone")).toBe(true)
    expect(isSpotTool("brush")).toBe(false)
  })

  it("commitSpots writes the list and one history step with its label", () => {
    useEditorStore.getState().openInEditor("a")
    const spot = {
      id: "s",
      mode: "heal",
      srcX: 0,
      srcY: 0,
      dstX: 0.5,
      dstY: 0.5,
      radius: 0.1,
      feather: 50,
      opacity: 100
    } as const
    commitSpots([spot], "Add spot")
    expect(useEditorStore.getState().editSettings.retouch).toEqual([spot])
    const history = useAppStore.getState().catalog.images[0].history
    expect(history.at(-1)?.label).toBe("Add spot")
  })
})

describe("tone curve drawing helpers", () => {
  it("curvePath samples the curve from the left edge to the right, y up", () => {
    const d = curvePath(x => x)
    expect(d.startsWith("M0.0 256.0L")).toBe(true)
    expect(d.endsWith("L256.0 0.0")).toBe(true)
    expect(d.match(/L/g)).toHaveLength(96)
  })

  it("toLevel reads 0..1 as a 0..255 level", () => {
    expect([toLevel(0), toLevel(0.5), toLevel(1)]).toEqual([0, 128, 255])
  })
})

describe.each([
  ["sampleForUpright", sampleForUpright, 512],
  ["sampleActiveImageData", sampleActiveImageData, 256]
])("%s", (_name, sample, size) => {
  it("is null with no photo, an unknown photo or a bitmap that cannot load", async () => {
    useAppStore.setState(s => void (s.catalog.activeImageId = null))
    expect(await sample()).toBeNull()
    useEditorStore.setState({ editingImageId: "ghost" })
    expect(await sample()).toBeNull()
    useAppStore.getState().catalog.setActiveImage("a")
    useEditorStore.setState({ editingImageId: null })
    loadEditBitmap.mockImplementation(async () => null)
    expect(await sample()).toBeNull()
    expect(samplePixels).not.toHaveBeenCalled()
  })

  it("is null when the canvas has no 2D context", async () => {
    useAppStore.getState().catalog.setActiveImage("a")
    HTMLCanvasElement.prototype.getContext = (() => null) as never
    expect(await sample()).toBeNull()
  })

  it("draws the photo onto a canvas of its size and samples it down", async () => {
    useAppStore.getState().catalog.setActiveImage("a")
    const out = await sample()
    expect(loadEditBitmap.mock.calls[0][0]).toBe(useAppStore.getState().catalog.images[0])
    expect(drawImage).toHaveBeenCalledWith(bitmap, 0, 0)
    const [canvas, max] = samplePixels.mock.calls[0] as [HTMLCanvasElement, number]
    expect([canvas.width, canvas.height, max]).toEqual([800, 600, size])
    expect<unknown>(out).toBe(samplePixels.mock.results[0].value)
  })

  it("prefers the photo open in the editor over the active one", async () => {
    useAppStore.getState().catalog.setActiveImage("a")
    useAppStore.setState(s => void s.catalog.images.push(makeImageRecord("b")))
    useEditorStore.setState({ editingImageId: "b" })
    await sample()
    expect((loadEditBitmap.mock.calls[0][0] as { id: string }).id).toBe("b")
  })
})

describe("useCurveReset", () => {
  it("is at default for a straight channel and offers a labelled reset", () => {
    useEditorStore.getState().openInEditor("a")
    const { result } = renderHook(() => useCurveReset("red"))
    expect(result.current.isDefault).toBe(true)
    expect(result.current.label).toBe("Reset Red")
  })

  it("resets a bent channel as one undo step named after the mode", () => {
    const editor = useEditorStore.getState()
    editor.openInEditor("a")
    editor.setAdjustment("toneCurve.green", [
      [0, 0],
      [0.5, 0.8],
      [1, 1]
    ])
    const { result } = renderHook(() => useCurveReset("green"))
    expect(result.current.isDefault).toBe(false)
    act(() => result.current.reset())
    expect(result.current.isDefault).toBe(true)
    expect(useEditorStore.getState().editSettings.toneCurve.green).toEqual(createDefaultToneCurve().green)
    expect(useAppStore.getState().catalog.images[0].history.at(-1)?.label).toBe("Reset Curve Green")
  })

  it("resets every parametric field of the parametric mode", () => {
    const editor = useEditorStore.getState()
    editor.openInEditor("a")
    editor.setAdjustment("toneCurve.lights", 30)
    editor.setAdjustment("toneCurve.shadowSplit", 10)
    const { result } = renderHook(() => useCurveReset("parametric"))
    expect(result.current.isDefault).toBe(false)
    act(() => result.current.reset())
    const defaults = createDefaultToneCurve()
    const curve = useEditorStore.getState().editSettings.toneCurve
    expect([curve.lights, curve.shadowSplit]).toEqual([defaults.lights, defaults.shadowSplit])
    expect(result.current.isDefault).toBe(true)
  })
})
