/** The Color panel: B&W, Auto WB, the as-shot white balance of a RAW, and the phone Grading / Color mix sub-views. */
import { afterEach, beforeEach, describe, expect, it } from "bun:test"
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react"
import { mockModule } from "@/test/mock-module"
import { resetStore } from "@/test/store-test-utils"
import { makeImageRecord } from "@/test/factories"
import { RAW_PROCESS_VERSION } from "@/core/entities/image-record"
import { useAppStore } from "@/app/stores"
import { dismissToast, getSnapshot } from "@/shared/components/ui/services/toast.service"

/** What the stand-in for the photo sampling does in the current test. */
const sampling = { pixels: null as ImageData | null, error: null as Error | null, wait: Promise.resolve() }

/** A warm photo, so the white balance estimate finds a cast to correct. */
const warmPixels = (): ImageData => {
  const data = new Uint8ClampedArray(64 * 64 * 4)
  for (let i = 0; i < data.length; i += 4) data.set([200, 120, 60, 255], i)
  return { data, width: 64, height: 64, colorSpace: "srgb" } as ImageData
}

await mockModule("@/features/develop/components/edit-panel/helpers/sample-image-data.helpers", () => ({
  sampleActiveImageData: async () => {
    await sampling.wait
    if (sampling.error) throw sampling.error
    return sampling.pixels
  }
}))

const { useDevelopUiStore, useEditorStore } = await import("../../../../../stores")
const { ColorPanel } = await import("../../../components/panels/ColorPanel")

let store: ReturnType<typeof resetStore>
const ed = () => useEditorStore.getState()
const labels = () =>
  store
    .getState()
    .catalog.images.find(i => i.id === "a")!
    .history.map(h => h.label)
const toasts = () => getSnapshot().map(t => `${t.type}:${t.title}${t.description ? `:${t.description}` : ""}`)
const settle = () => act(() => new Promise<void>(resolve => setTimeout(resolve, 20)))

beforeEach(() => {
  store = resetStore(["a"])
  useEditorStore.setState(useEditorStore.getInitialState(), true)
  useDevelopUiStore.setState(useDevelopUiStore.getInitialState(), true)
  ed().openInEditor("a")
  sampling.pixels = warmPixels()
  sampling.error = null
  sampling.wait = Promise.resolve()
})
afterEach(() => {
  cleanup()
  getSnapshot().forEach(t => dismissToast(t.id))
})

describe("ColorPanel on desktop", () => {
  it("has the four colour sliders and no sub-view chips", () => {
    render(<ColorPanel />)
    for (const name of ["Temp", "Tint", "Vibrance", "Saturation"])
      expect(screen.getByRole("slider", { name })).toBeInTheDocument()
    expect(screen.queryByRole("button", { name: "Grading" })).toBeNull()
  })

  it("the B&W switch turns monochrome on and off as one undo step each", () => {
    render(<ColorPanel />)
    const bw = screen.getByRole("switch", { name: "B&W" })
    fireEvent.click(bw)
    expect(ed().editSettings.monochrome).toBe(true)
    fireEvent.click(bw)
    expect(ed().editSettings.monochrome).toBe(false)
    expect(labels()).toEqual(["B&W On", "B&W Off"])
  })

  it("Auto WB sets temperature and tint from the photo as one undo step", async () => {
    render(<ColorPanel />)
    fireEvent.click(screen.getByRole("button", { name: "Auto WB" }))
    await settle()
    expect(labels()).toEqual(["Auto White Balance"])
    expect(ed().editSettings.temp).not.toBe(0)
  })

  it("Auto WB warns when the photo cannot be read", async () => {
    sampling.pixels = null
    render(<ColorPanel />)
    fireEvent.click(screen.getByRole("button", { name: "Auto WB" }))
    await settle()
    expect(toasts()).toEqual(["warning:Auto WB unavailable:Could not load image pixels."])
    expect(labels()).toEqual([])
  })

  it("Auto WB reports a failure with its message", async () => {
    sampling.error = new Error("no pixels")
    render(<ColorPanel />)
    fireEvent.click(screen.getByRole("button", { name: "Auto WB" }))
    await settle()
    expect(toasts()).toEqual(["error:Auto white balance failed:no pixels"])
  })

  it("says the white balance is approximate while the RAW preview is a JPEG", () => {
    useDevelopUiStore.setState({ rawPreview: "jpeg" })
    render(<ColorPanel />)
    expect(screen.getByText("White balance is approximate until the RAW has loaded.")).toBeInTheDocument()
  })

  it("names the as-shot white balance of a RAW and shows temperature in kelvin", () => {
    useAppStore.setState(s => ({
      catalog: {
        ...s.catalog,
        images: [
          makeImageRecord("a", {
            isRaw: true,
            processVersion: RAW_PROCESS_VERSION,
            asShot: { kelvin: 5200, tint: 4 }
          })
        ]
      }
    }))
    render(<ColorPanel />)
    expect(screen.getByText("As shot: 5200 K, tint 4")).toBeInTheDocument()
    expect((screen.getByLabelText("Temp value") as HTMLInputElement).value).toBe("5200")
    expect((screen.getByLabelText("Tint value") as HTMLInputElement).value).toBe("+4")
  })

  it("shows neither note for an ordinary photo", () => {
    render(<ColorPanel />)
    expect(screen.queryByText(/As shot/)).toBeNull()
    expect(screen.queryByText(/approximate/)).toBeNull()
  })
})

describe("ColorPanel on a phone", () => {
  it("has Grading and Color mix chips, B&W and Auto WB pills and a reset in one row", () => {
    render(<ColorPanel compact />)
    expect(
      screen
        .getAllByRole("button")
        .slice(0, 5)
        .map(b => b.textContent || b.getAttribute("aria-label"))
    ).toEqual(["Grading", "Color mix", "B&W", "Auto WB", "Reset Color settings"])
  })

  it("the B&W pill shows whether it is on", () => {
    render(<ColorPanel compact />)
    const bw = screen.getByRole("button", { name: "B&W" })
    expect(bw).toHaveAttribute("aria-pressed", "false")
    fireEvent.click(bw)
    expect(ed().editSettings.monochrome).toBe(true)
    expect(bw).toHaveAttribute("aria-pressed", "true")
    expect(labels()).toEqual(["B&W On"])
  })

  it("the Auto WB pill is busy until the photo has been analysed", async () => {
    let open = () => {}
    sampling.wait = new Promise<void>(resolve => (open = resolve))
    render(<ColorPanel compact />)
    fireEvent.click(screen.getByRole("button", { name: "Auto WB" }))
    const pill = screen.getByRole("button", { name: "Auto WB" })
    expect(pill).toBeDisabled()
    expect(pill).toHaveAttribute("aria-busy", "true")
    open()
    await settle()
    expect(screen.getByRole("button", { name: "Auto WB" })).toBeEnabled()
    expect(labels()).toEqual(["Auto White Balance"])
  })

  it("Grading and Color mix open as sub-views whose Done returns to the base view", () => {
    render(<ColorPanel compact />)
    fireEvent.click(screen.getByRole("button", { name: "Grading" }))
    expect(screen.queryByRole("slider", { name: "Temp" })).toBeNull()
    expect(screen.getAllByRole("tab").map(t => t.getAttribute("aria-label"))).toEqual([
      "Shadows",
      "Midtones",
      "Highlights",
      "Global"
    ])
    fireEvent.click(screen.getByRole("button", { name: "Done" }))
    expect(screen.getByRole("slider", { name: "Temp" })).toBeInTheDocument()

    fireEvent.click(screen.getByRole("button", { name: "Color mix" }))
    expect(screen.getAllByRole("tab").map(t => t.textContent)).toEqual(["Hue", "Saturation", "Luminance"])
    fireEvent.click(screen.getByRole("button", { name: "Done" }))
    expect(screen.getByRole("slider", { name: "Temp" })).toBeInTheDocument()
  })
})
