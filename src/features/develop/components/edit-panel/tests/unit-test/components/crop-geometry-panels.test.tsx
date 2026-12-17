/** The Crop panel (orientation, aspect, pixel fields, switches) and the Geometry panel (Upright, flips, sliders). */
import { afterEach, beforeEach, describe, expect, it } from "bun:test"
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react"
import { mockModule } from "@/test/mock-module"
import { resetStore } from "@/test/store-test-utils"
import { getAnnouncerState } from "@/shared/components/a11y/services/announcer.service"
import { dismissToast, getSnapshot } from "@/shared/components/ui/services/toast.service"

/** What the stand-ins for the Upright sampling and the horizon detection do in the current test. */
const upright = {
  pixels: { width: 8, height: 8 } as ImageData | null,
  error: null as Error | null,
  wait: Promise.resolve(),
  horizon: { angle: 2, confidence: 0.8 }
}

await mockModule("@/features/develop/components/edit-panel/helpers/geometry-panel.helpers", async original => ({
  ...original,
  sampleForUpright: async () => {
    await upright.wait
    if (upright.error) throw upright.error
    return upright.pixels
  }
}))
await mockModule("@/features/develop/helpers", async original => ({
  ...original,
  detectHorizonAngle: () => upright.horizon
}))

const { useEditorStore } = await import("../../../../../stores")
const { onTransformPulse } = await import("../../../../viewer/helpers")
const { CropPanel } = await import("../../../components/panels/CropPanel")
const { GeometryPanel } = await import("../../../components/panels/GeometryPanel")

let store: ReturnType<typeof resetStore>
const ed = () => useEditorStore.getState()
const settings = () => ed().editSettings
const labels = () =>
  store
    .getState()
    .catalog.images.find(i => i.id === "a")!
    .history.map(h => h.label)
const toasts = () => getSnapshot().map(t => `${t.type}:${t.title}${t.description ? `:${t.description}` : ""}`)
const settle = () => act(() => new Promise<void>(resolve => setTimeout(resolve, 20)))
/** Types a value into a number box and commits it with Enter. */
const commitNumber = (name: string, value: string) => {
  const input = screen.getByLabelText(name)
  fireEvent.change(input, { target: { value } })
  fireEvent.keyDown(input, { key: "Enter" })
}
/** Chooses an option of the open select list. */
const pickOption = async (name: string) => {
  const option = await screen.findByRole("option", { name })
  fireEvent.pointerDown(option)
  fireEvent.click(option)
  await settle()
}
const pulses: string[] = []
let stopPulses = () => {}

beforeEach(() => {
  store = resetStore(["a"])
  useEditorStore.setState(useEditorStore.getInitialState(), true)
  ed().openInEditor("a")
  upright.pixels = { width: 8, height: 8 } as ImageData
  upright.error = null
  upright.wait = Promise.resolve()
  upright.horizon = { angle: 2, confidence: 0.8 }
  pulses.length = 0
  stopPulses = onTransformPulse(kind => pulses.push(kind))
})
afterEach(() => {
  stopPulses()
  cleanup()
  getSnapshot().forEach(t => dismissToast(t.id))
})

describe("CropPanel", () => {
  it("shows the crop in the photo's own pixels", () => {
    render(<CropPanel />)
    expect(["X", "Y", "Width", "Height"].map(n => (screen.getByLabelText(n) as HTMLInputElement).value)).toEqual([
      "0",
      "0",
      "6000",
      "4000"
    ])
  })

  it("a quarter turn right turns the photo, carries the crop along and is one undo step", () => {
    ed().setAdjustment("crop.rect", { x: 0.1, y: 0.2, width: 0.5, height: 0.4 })
    render(<CropPanel />)
    fireEvent.click(screen.getByRole("button", { name: "Rotate right 90°" }))
    expect(settings().geometry.rotate90).toBe(90)
    expect(settings().crop.rect.x).toBeCloseTo(0.4)
    expect(settings().crop.rect.y).toBeCloseTo(0.1)
    expect(settings().crop.rect.width).toBeCloseTo(0.4)
    expect(settings().crop.rect.height).toBeCloseTo(0.5)
    expect(labels()).toEqual(["Rotate Right"])
    expect(pulses).toEqual(["rotateRight"])
    // The fields now speak of the turned photo, 4000 x 6000.
    expect((screen.getByLabelText("Width") as HTMLInputElement).value).toBe("1600")
  })

  it("a quarter turn left wraps from 0 to 270", () => {
    render(<CropPanel />)
    fireEvent.click(screen.getByRole("button", { name: "Rotate left 90°" }))
    expect(settings().geometry.rotate90).toBe(270)
    expect(labels()).toEqual(["Rotate Left"])
    expect(pulses).toEqual(["rotateLeft"])
  })

  it("the flip buttons show their state and each flip is one undo step", () => {
    render(<CropPanel />)
    const h = screen.getByRole("button", { name: "Flip horizontal" })
    const v = screen.getByRole("button", { name: "Flip vertical" })
    expect(h).toHaveAttribute("aria-pressed", "false")
    fireEvent.click(h)
    fireEvent.click(v)
    expect(settings().geometry.flipH).toBe(true)
    expect(settings().geometry.flipV).toBe(true)
    expect(h).toHaveAttribute("aria-pressed", "true")
    fireEvent.click(h)
    expect(settings().geometry.flipH).toBe(false)
    expect(labels()).toEqual(["Flip Horizontal", "Flip Vertical", "Flip Horizontal"])
    expect(pulses).toEqual(["flipH", "flipV", "flipH"])
  })

  it("choosing an aspect ratio frames a centred crop of it and turns the crop on", async () => {
    render(<CropPanel />)
    fireEvent.click(screen.getByRole("combobox", { name: "Crop aspect ratio" }))
    await pickOption("1:1")
    expect(settings().crop.aspectRatio).toBe("1:1")
    expect(settings().crop.enabled).toBe(true)
    expect(labels()).toEqual(["Crop Aspect 1:1"])
    expect((screen.getByLabelText("Width") as HTMLInputElement).value).toBe("4000")
    expect((screen.getByLabelText("Height") as HTMLInputElement).value).toBe("4000")
    expect((screen.getByLabelText("X") as HTMLInputElement).value).toBe("1000")
  })

  it("a custom ratio shows two number boxes that apply a typed ratio and ignore nonsense", async () => {
    render(<CropPanel />)
    expect(screen.queryByLabelText("Custom aspect width")).toBeNull()
    fireEvent.click(screen.getByRole("combobox", { name: "Crop aspect ratio" }))
    await pickOption("Custom")
    expect(settings().crop.aspectRatio).toBe("custom")

    fireEvent.change(screen.getByLabelText("Custom aspect width"), { target: { value: "2" } })
    expect(settings().crop.customRatio).toEqual([2, 1])
    fireEvent.change(screen.getByLabelText("Custom aspect height"), { target: { value: "3" } })
    expect(settings().crop.customRatio).toEqual([2, 3])
    expect(labels()).toEqual(["Crop Aspect custom", "Crop Aspect custom", "Crop Aspect custom"])

    fireEvent.change(screen.getByLabelText("Custom aspect width"), { target: { value: "0" } })
    fireEvent.change(screen.getByLabelText("Custom aspect width"), { target: { value: "-4" } })
    fireEvent.change(screen.getByLabelText("Custom aspect height"), { target: { value: "" } })
    expect(settings().crop.customRatio).toEqual([2, 3])
    expect(labels()).toHaveLength(3)
  })

  it("typing a position moves the crop, commits one undo step and announces the new frame", () => {
    ed().setAdjustment("crop.rect", { x: 0, y: 0, width: 0.5, height: 0.5 })
    render(<CropPanel />)
    commitNumber("X", "600")
    expect(settings().crop.enabled).toBe(true)
    expect(settings().crop.rect.x).toBeCloseTo(0.1)
    expect(labels()).toEqual(["Crop"])
    expect(getAnnouncerState().polite).toContain("Crop 3000 × 2000 px, at 600, 0")
  })

  it("typing a size under a locked aspect ratio resizes the other side to match", () => {
    ed().setAdjustment("crop.aspectRatio", "1:1")
    ed().setAdjustment("crop.rect", { x: 0, y: 0, width: 0.5, height: 0.75 })
    render(<CropPanel />)
    commitNumber("Width", "3000")
    expect((screen.getByLabelText("Height") as HTMLInputElement).value).toBe("3000")
    expect(settings().crop.rect.height).toBeCloseTo(0.75)
    commitNumber("Height", "2000")
    expect((screen.getByLabelText("Width") as HTMLInputElement).value).toBe("2000")
  })

  it("the Angle slider records its own undo step", () => {
    render(<CropPanel />)
    commitNumber("Angle value", "10")
    expect(settings().crop.angle).toBe(10)
    expect(labels()).toEqual(["Crop Angle +10.0"])
  })

  it("the Constrain and Enable switches are one undo step each", () => {
    render(<CropPanel />)
    fireEvent.click(screen.getByRole("switch", { name: "Constrain to image" }))
    expect(settings().crop.constrainToImage).toBe(false)
    fireEvent.click(screen.getByRole("switch", { name: "Enable crop" }))
    expect(settings().crop.enabled).toBe(true)
    fireEvent.click(screen.getByRole("switch", { name: "Enable crop" }))
    expect(labels()).toEqual(["Constrain Crop Off", "Crop On", "Crop Off"])
  })

  it("on desktop keeps the reset in the header and adds the tool hint; on a phone it is the reverse", () => {
    const desktop = render(<CropPanel />)
    expect(screen.queryByRole("button", { name: "Reset Crop settings" })).toBeNull()
    expect(screen.getByText(/Crop tool/)).toBeInTheDocument()
    desktop.unmount()
    render(<CropPanel compact />)
    expect(screen.getByRole("button", { name: "Reset Crop settings" })).toBeInTheDocument()
    expect(screen.queryByText(/Crop tool/)).toBeNull()
  })
})

describe("GeometryPanel on desktop", () => {
  const mode = (name: string) => screen.getByRole("button", { name })

  it("offers five Upright modes with Off chosen and Full unavailable", () => {
    render(<GeometryPanel />)
    expect(["Off", "Auto", "Level", "Guided", "Full"].map(n => mode(n).getAttribute("aria-pressed"))).toEqual([
      "true",
      "false",
      "false",
      "false",
      "false"
    ])
    expect(mode("Full")).toBeDisabled()
  })

  it("Auto levels the horizon from the detected tilt, sets the mode and takes one undo step", async () => {
    render(<GeometryPanel />)
    fireEvent.click(mode("Auto"))
    await settle()
    expect(settings().geometry.rotate).toBe(-2)
    expect(settings().geometry.upright).toBe("auto")
    expect(labels()).toEqual(["Auto Upright"])
    expect(toasts()).toEqual(["info:Auto upright:Corrected 2.0° horizon tilt."])
    expect(mode("Auto")).toHaveAttribute("aria-pressed", "true")
  })

  it("Level does the same under its own mode and stays within 45 degrees", async () => {
    upright.horizon = { angle: -90, confidence: 0.9 }
    render(<GeometryPanel />)
    fireEvent.click(mode("Level"))
    await settle()
    expect(settings().geometry.rotate).toBe(45)
    expect(settings().geometry.upright).toBe("level")
  })

  it("a low-confidence tilt is applied but flagged for manual adjustment", async () => {
    upright.horizon = { angle: 1.5, confidence: 0.05 }
    render(<GeometryPanel />)
    fireEvent.click(mode("Auto"))
    await settle()
    expect(toasts()).toEqual(["warning:Horizon unclear — adjust manually:Detected 1.5° tilt at low confidence."])
    expect(settings().geometry.rotate).toBe(-1.5)
  })

  it("warns when the photo cannot be read", async () => {
    upright.pixels = null
    render(<GeometryPanel />)
    fireEvent.click(mode("Auto"))
    await settle()
    expect(toasts()).toEqual(["warning:Auto upright unavailable:Could not load image pixels."])
    expect(settings().geometry.upright).toBe("off")
    expect(labels()).toEqual([])
  })

  it("reports a failure with its message and frees the modes again", async () => {
    upright.error = new Error("worker died")
    render(<GeometryPanel />)
    fireEvent.click(mode("Auto"))
    await settle()
    expect(toasts()).toEqual(["error:Auto upright failed:worker died"])
    expect(mode("Level")).toBeEnabled()
  })

  it("locks the modes while the analysis runs", async () => {
    let open = () => {}
    upright.wait = new Promise<void>(resolve => (open = resolve))
    render(<GeometryPanel />)
    fireEvent.click(mode("Auto"))
    expect(mode("Level")).toBeDisabled()
    fireEvent.click(mode("Level"))
    open()
    await settle()
    expect(settings().geometry.upright).toBe("auto")
    expect(labels()).toEqual(["Auto Upright"])
  })

  it("Off puts Upright back as one undo step, and Guided arms the guide tool", async () => {
    ed().setAdjustment("geometry.upright", "level")
    render(<GeometryPanel />)
    fireEvent.click(mode("Off"))
    expect(settings().geometry.upright).toBe("off")
    expect(labels()).toEqual(["Upright off"])
    fireEvent.click(mode("Guided"))
    expect(ed().activeTool).toBe("guided-upright")
  })

  it("clicking the chosen mode again does nothing", () => {
    ed().setAdjustment("geometry.upright", "level")
    render(<GeometryPanel />)
    fireEvent.click(mode("Level"))
    expect(settings().geometry.upright).toBe("level")
    expect(labels()).toEqual([])
  })

  it("has the seven geometry sliders and records an edit under its name", () => {
    render(<GeometryPanel />)
    expect(screen.getAllByRole("slider").map(s => s.getAttribute("aria-label"))).toEqual([
      "Rotate",
      "Vertical",
      "Horizontal",
      "Scale",
      "X Offset",
      "Y Offset",
      "Aspect"
    ])
    commitNumber("Vertical value", "20")
    expect(settings().geometry.vertical).toBe(20)
    expect(labels()).toEqual(["Vertical +20"])
  })

  it("the flip buttons toggle with their state shown, one undo step each", () => {
    render(<GeometryPanel />)
    const h = screen.getByRole("button", { name: "Flip H" })
    fireEvent.click(h)
    fireEvent.click(screen.getByRole("button", { name: "Flip V" }))
    expect(h).toHaveAttribute("aria-pressed", "true")
    expect(settings().geometry.flipV).toBe(true)
    fireEvent.click(h)
    expect(labels()).toEqual(["Flip Horizontal", "Flip Vertical", "Flip Horizontal"])
  })
})

describe("GeometryPanel on a phone", () => {
  it("shows the Upright chips without Full, and the sliders in the usual order", () => {
    render(<GeometryPanel compact />)
    expect(
      screen
        .getAllByRole("button")
        .slice(0, 5)
        .map(b => b.textContent || b.getAttribute("aria-label"))
    ).toEqual(["Off", "Auto", "Level", "Guided", "Reset Geometry settings"])
    expect(screen.getAllByRole("slider").map(s => s.getAttribute("aria-label"))).toEqual([
      "Vertical",
      "Horizontal",
      "Rotate",
      "Aspect",
      "Scale",
      "X Offset",
      "Y Offset"
    ])
  })

  it("a chip runs Auto, locks all chips meanwhile and shows the chosen mode afterwards", async () => {
    let open = () => {}
    upright.wait = new Promise<void>(resolve => (open = resolve))
    render(<GeometryPanel compact />)
    fireEvent.click(screen.getByRole("button", { name: "Auto" }))
    expect(screen.getByRole("button", { name: "Level" })).toBeDisabled()
    open()
    await settle()
    expect(settings().geometry.upright).toBe("auto")
    expect(screen.getByRole("button", { name: "Auto" })).toHaveAttribute("aria-pressed", "true")
    expect(screen.getByRole("button", { name: "Level" })).toBeEnabled()
  })

  it("the Off chip resets Upright and Guided arms the guide tool", () => {
    ed().setAdjustment("geometry.upright", "auto")
    render(<GeometryPanel compact />)
    fireEvent.click(screen.getByRole("button", { name: "Off" }))
    expect(settings().geometry.upright).toBe("off")
    fireEvent.click(screen.getByRole("button", { name: "Guided" }))
    expect(ed().activeTool).toBe("guided-upright")
  })
})
