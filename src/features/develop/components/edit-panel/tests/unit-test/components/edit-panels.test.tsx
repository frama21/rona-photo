/** Detail, Effects, HSL, Light, LUT and Optics panels and the shared panel chrome (reset buttons, chips, headings). */
import { afterEach, beforeEach, describe, expect, it } from "bun:test"
import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react"
import { mockModule } from "@/test/mock-module"
import { stubGlobal, unstubAllGlobals } from "@/test/globals"
import { resetStore } from "@/test/store-test-utils"
import { DESKTOP_QUERY } from "@/app/config"
import { useAppStore } from "@/app/stores"
import { dismissToast, getSnapshot } from "@/shared/components/ui/services/toast.service"

/** What the stand-ins for the photo sampling and the LUT import do in the current test. */
const sampling = { pixels: null as ImageData | null, error: null as Error | null }
const lutImport = { error: null as Error | null }

/** A warm, unevenly lit photo, so every estimate finds something to correct. */
const photoPixels = (): ImageData => {
  const data = new Uint8ClampedArray(64 * 64 * 4)
  for (let i = 0; i < data.length; i += 4) data.set([120 + (i % 64), 80, 40, 255], i)
  return { data, width: 64, height: 64, colorSpace: "srgb" } as ImageData
}

await mockModule("@/features/develop/components/edit-panel/helpers/sample-image-data.helpers", () => ({
  sampleActiveImageData: async () => {
    if (sampling.error) throw sampling.error
    return sampling.pixels
  }
}))
await mockModule("@/shared/services/catalog", async original => ({
  ...original,
  importLutFile: async (file: File) => {
    if (lutImport.error) throw lutImport.error
    return file.name
  }
}))
await mockModule("@/features/develop/components/ai-enhance", async original => ({
  ...original,
  AiEnhanceSection: () => <p>ai-enhance-section</p>
}))

const { useDevelopUiStore, useEditorStore } = await import("../../../../../stores")
const { DetailPanel } = await import("../../../components/panels/DetailPanel")
const { EffectsPanel } = await import("../../../components/panels/EffectsPanel")
const { HSLPanel } = await import("../../../components/panels/HSLPanel")
const { LightPanel } = await import("../../../components/panels/LightPanel")
const { LutPanel } = await import("../../../components/panels/LutPanel")
const { OpticsPanel } = await import("../../../components/panels/OpticsPanel")
const { PanelCaption, PanelSections, ResetPanelButton } = await import("../../../components/panels/PanelChrome")

let store: ReturnType<typeof resetStore>
const ed = () => useEditorStore.getState()
const labels = () =>
  store
    .getState()
    .catalog.images.find(i => i.id === "a")!
    .history.map(h => h.label)
const toasts = () => getSnapshot().map(t => `${t.type}:${t.title}${t.description ? `:${t.description}` : ""}`)
/** Lets promise chains settle. */
const settle = () => act(() => new Promise<void>(resolve => setTimeout(resolve, 20)))
/** Types a value into a slider's number box and commits it with Enter, like a user. */
const commitNumber = (name: string, value: string, index = 0) => {
  const input = screen.getAllByLabelText(`${name} value`)[index]
  fireEvent.change(input, { target: { value } })
  fireEvent.keyDown(input, { key: "Enter" })
}
const stubDesktop = (desktop: boolean) =>
  stubGlobal("matchMedia", (query: string) => ({
    matches: desktop && query === DESKTOP_QUERY,
    media: query,
    addEventListener: () => {},
    removeEventListener: () => {}
  }))

beforeEach(() => {
  store = resetStore(["a"])
  useEditorStore.setState(useEditorStore.getInitialState(), true)
  useDevelopUiStore.setState(useDevelopUiStore.getInitialState(), true)
  ed().openInEditor("a")
  sampling.pixels = photoPixels()
  sampling.error = null
  lutImport.error = null
  stubDesktop(true)
})
afterEach(() => {
  cleanup()
  getSnapshot().forEach(t => dismissToast(t.id))
  unstubAllGlobals()
})

describe("panel chrome", () => {
  it("the reset button restores only its panel's settings as one undo step", () => {
    ed().setAdjustment("vignette.amount", -40)
    ed().setAdjustment("exposure", 1)
    render(<ResetPanelButton panel="effects" />)
    fireEvent.click(screen.getByRole("button", { name: "Reset Effects settings" }))
    expect(ed().editSettings.vignette.amount).toBe(0)
    expect(ed().editSettings.exposure).toBe(1)
    expect(labels()).toEqual(["Reset Effects"])
  })

  it("stacked sections get a heading each, the reset sits on the first heading and a heading-less section has none", () => {
    render(
      <PanelSections
        compact={false}
        label="Things"
        panel="detail"
        sections={[
          { value: "a", label: "Alpha", heading: false, content: <p>alpha body</p> },
          { value: "b", label: "Beta", content: <p>beta body</p> },
          { value: "c", label: "Gamma", content: <p>gamma body</p> }
        ]}
      />
    )
    expect(screen.getAllByRole("heading").map(h => h.textContent)).toEqual(["Beta", "Gamma"])
    expect(screen.getAllByRole("button", { name: "Reset Detail settings" })).toHaveLength(1)
    const betaRow = screen.getByRole("heading", { name: "Beta" }).parentElement!
    expect(within(betaRow).getByRole("button", { name: "Reset Detail settings" })).toBeInTheDocument()
    expect(screen.getByText("alpha body")).toBeInTheDocument()
    expect(screen.getByText("gamma body")).toBeInTheDocument()
  })

  it("stacked sections without a panel have no reset button", () => {
    render(
      <PanelSections
        compact={false}
        label="Things"
        sections={[{ value: "b", label: "Beta", content: <PanelCaption>a hint</PanelCaption> }]}
      />
    )
    expect(screen.queryByRole("button")).toBeNull()
    expect(screen.getByText("a hint")).toBeInTheDocument()
  })

  it("compact sections are chips showing one section at a time, with the reset at the end of the row", () => {
    render(
      <PanelSections
        compact
        label="Things"
        panel="effects"
        sections={[
          { value: "a", label: "Alpha", content: <p>alpha body</p> },
          { value: "b", label: "Beta", content: <p>beta body</p> }
        ]}
      />
    )
    expect(screen.getByRole("tablist", { name: "Things" })).toBeInTheDocument()
    expect(screen.getByText("alpha body")).toBeInTheDocument()
    expect(screen.queryByText("beta body")).toBeNull()
    act(() => screen.getByRole("tab", { name: "Beta" }).focus())
    expect(screen.getByText("beta body")).toBeInTheDocument()
    expect(screen.getByRole("button", { name: "Reset Effects settings" })).toBeInTheDocument()
  })

  it("compact sections without a panel have no reset button", () => {
    render(<PanelSections compact label="Things" sections={[{ value: "a", label: "Alpha", content: <p>x</p> }]} />)
    expect(screen.queryByRole("button")).toBeNull()
  })
})

describe("DetailPanel", () => {
  it("stacks Sharpening and Noise reduction and records each slider edit under its own label", () => {
    render(<DetailPanel />)
    expect(screen.getAllByRole("heading").map(h => h.textContent)).toEqual(["Sharpening", "Noise reduction"])
    commitNumber("Amount", "40")
    expect(ed().editSettings.sharpening.amount).toBe(40)
    commitNumber("Luminance", "30")
    expect(ed().editSettings.noiseReduction.luminance).toBe(30)
    expect(labels()).toEqual(["Sharpen Amount +40", "NR Luminance +30"])
  })

  it("offers AI denoise and super-resolution on desktop, opening the Enhancement dialog for the open photo", () => {
    render(<DetailPanel />)
    fireEvent.click(screen.getByRole("button", { name: "AI Denoise" }))
    expect(useAppStore.getState().ui.enhanceTargetIds).toEqual(["a"])
    expect(useAppStore.getState().ui.enhanceDialogOpen).toBe(true)
    useAppStore.getState().ui.closeModal("enhance")
    fireEvent.click(screen.getByRole("button", { name: "Super-resolution" }))
    expect(useAppStore.getState().ui.enhanceDialogOpen).toBe(true)
  })

  it("has no AI buttons without an open photo", () => {
    useEditorStore.setState({ editingImageId: null })
    store.getState().catalog.setActiveImage(null)
    render(<DetailPanel />)
    expect(screen.queryByRole("button", { name: "AI Denoise" })).toBeNull()
  })

  it("on a phone shows chips with an AI tab that loads the enhancement section, and no AI buttons", async () => {
    render(<DetailPanel compact />)
    expect(screen.getAllByRole("tab").map(t => t.textContent)).toEqual(["Sharpening", "Noise reduction", "AI"])
    expect(screen.queryByRole("button", { name: "AI Denoise" })).toBeNull()
    act(() => screen.getByRole("tab", { name: "AI" }).focus())
    expect(await screen.findByText("ai-enhance-section")).toBeInTheDocument()
  })
})

describe("EffectsPanel", () => {
  it("shows Clarity and Dehaze without a heading, then Vignette and Grain under theirs", () => {
    render(<EffectsPanel />)
    expect(screen.getAllByRole("heading").map(h => h.textContent)).toEqual(["Vignette", "Grain"])
    expect(screen.getByRole("slider", { name: "Clarity" })).toBeInTheDocument()
    expect(screen.getByRole("slider", { name: "Dehaze" })).toBeInTheDocument()
  })

  it("records Vignette and Grain edits under their own labels and Clarity under its name", () => {
    render(<EffectsPanel />)
    commitNumber("Amount", "-30", 0)
    commitNumber("Amount", "20", 1)
    commitNumber("Clarity", "10")
    expect(ed().editSettings.vignette.amount).toBe(-30)
    expect(ed().editSettings.grain.amount).toBe(20)
    expect(labels()).toEqual(["Vignette Amount -30", "Grain Amount +20", "Clarity +10"])
  })

  it("on a phone shows the three sections as chips", () => {
    render(<EffectsPanel compact />)
    expect(screen.getAllByRole("tab").map(t => t.textContent)).toEqual(["Effects", "Vignette", "Grain"])
    expect(screen.getByRole("slider", { name: "Clarity" })).toBeInTheDocument()
    act(() => screen.getByRole("tab", { name: "Grain" }).focus())
    expect(screen.getByRole("slider", { name: "Roughness" })).toBeInTheDocument()
  })
})

describe("HSLPanel", () => {
  it("has Hue, Saturation and Luminance tabs of eight colour rows each", () => {
    render(<HSLPanel />)
    expect(screen.getAllByRole("tab").map(t => t.textContent)).toEqual(["Hue", "Saturation", "Luminance"])
    expect(screen.getAllByRole("slider")).toHaveLength(8)
    expect(screen.getByRole("slider", { name: "Magenta" })).toBeInTheDocument()
    commitNumber("Red", "25")
    expect(ed().editSettings.hsl.red.hue).toBe(25)
    act(() => screen.getByRole("tab", { name: "Luminance" }).focus())
    commitNumber("Aqua", "-15")
    expect(ed().editSettings.hsl.aqua.lum).toBe(-15)
    expect(labels()).toEqual(["Red Hue +25", "Aqua Luminance -15"])
  })

  it("the desktop reset restores the mixer only", () => {
    ed().setAdjustment("hsl.red.hue", 25)
    render(<HSLPanel />)
    fireEvent.click(screen.getByRole("button", { name: /^Reset .* settings$/ }))
    expect(ed().editSettings.hsl.red.hue).toBe(0)
  })

  it("as the phone Color Mix view it has chips, a reset and Done that calls back", () => {
    let done = 0
    render(<HSLPanel onDone={() => done++} />)
    expect(screen.getByRole("tablist", { name: "Color mix" })).toBeInTheDocument()
    expect(screen.getAllByRole("tab").map(t => t.textContent)).toEqual(["Hue", "Saturation", "Luminance"])
    commitNumber("Blue", "12")
    expect(ed().editSettings.hsl.blue.hue).toBe(12)
    fireEvent.click(screen.getByRole("button", { name: /^Reset .* settings$/ }))
    expect(ed().editSettings.hsl.blue.hue).toBe(0)
    fireEvent.click(screen.getByRole("button", { name: "Done" }))
    expect(done).toBe(1)
  })
})

describe("LightPanel", () => {
  it("shows the Light sliders and the Auto and Curve buttons", () => {
    render(<LightPanel />)
    expect(screen.getByRole("slider", { name: "Exposure" })).toBeInTheDocument()
    expect(screen.getByRole("button", { name: "Auto" })).toBeInTheDocument()
    expect(screen.getByRole("button", { name: "Curve" })).toBeInTheDocument()
  })

  it("Auto warns when the photo cannot be read and changes nothing", async () => {
    sampling.pixels = null
    render(<LightPanel />)
    fireEvent.click(screen.getByRole("button", { name: "Auto" }))
    await settle()
    expect(toasts()).toEqual(["warning:Auto enhance unavailable:Could not load image pixels."])
    expect(labels()).toEqual([])
    expect(screen.getByRole("button", { name: "Auto" })).toBeEnabled()
  })

  it("Auto reports a failure with its message and gives the button back", async () => {
    sampling.error = new Error("decoder crashed")
    render(<LightPanel />)
    fireEvent.click(screen.getByRole("button", { name: "Auto" }))
    await settle()
    expect(toasts()).toEqual(["error:Auto enhance failed:decoder crashed"])
    expect(screen.getByRole("button", { name: "Auto" })).toBeEnabled()
  })

  it("on desktop the Curve button toggles the inline editor and points at it", () => {
    render(<LightPanel />)
    const button = screen.getByRole("button", { name: "Curve" })
    expect(button).toHaveAttribute("aria-pressed", "false")
    expect(button.getAttribute("aria-controls")).toBeNull()
    fireEvent.click(button)
    expect(screen.getByRole("tablist", { name: "Curve" })).toBeInTheDocument()
    expect(button).toHaveAttribute("aria-pressed", "true")
    expect(button).toHaveAttribute("aria-expanded", "true")
    expect(document.getElementById(button.getAttribute("aria-controls")!)).not.toBeNull()
    fireEvent.click(button)
    expect(screen.queryByRole("tablist", { name: "Curve" })).toBeNull()
  })

  it("on a phone the Curve button switches to Curve mode over the photo instead", () => {
    stubDesktop(false)
    render(<LightPanel />)
    const button = screen.getByRole("button", { name: "Curve" })
    expect(button.getAttribute("aria-pressed")).toBeNull()
    fireEvent.click(button)
    expect(useDevelopUiStore.getState().mobileCurve).toBe("rgb")
    expect(screen.queryByRole("tablist", { name: "Curve" })).toBeNull()
  })

  it("marks the Curve button once the curve has been edited", () => {
    const { unmount } = render(<LightPanel />)
    expect(screen.queryByText("(edited)")).toBeNull()
    unmount()
    ed().setAdjustment("toneCurve.red", [
      [0, 0.2],
      [1, 1]
    ])
    render(<LightPanel />)
    expect(screen.getByText("(edited)")).toBeInTheDocument()
  })
})

describe("LutPanel", () => {
  const pick = (root: HTMLElement, name = "film.cube") =>
    fireEvent.change(root.querySelector("input[type=file]")!, { target: { files: [new File(["x"], name)] } })

  it("without a LUT says so and keeps Intensity locked", () => {
    render(<LutPanel />)
    expect(screen.getByText("No LUT imported.")).toBeInTheDocument()
    expect(screen.getByLabelText("Intensity value")).toBeDisabled()
  })

  it("the Import button opens the file picker", () => {
    const { container } = render(<LutPanel />)
    const input = container.querySelector("input[type=file]") as HTMLInputElement
    let clicked = 0
    input.click = () => void clicked++
    fireEvent.click(screen.getByRole("button", { name: /Import LUT/ }))
    expect(clicked).toBe(1)
  })

  it("a picked LUT file is applied as one undo step and can then be removed", async () => {
    const { container } = render(<LutPanel />)
    pick(container)
    await settle()
    expect(ed().editSettings.lut.fileName).toBe("film.cube")
    expect(ed().editSettings.lut.enabled).toBe(true)
    expect(labels()).toEqual(["LUT film.cube"])
    expect(screen.getByText("film.cube")).toBeInTheDocument()
    expect(screen.getByLabelText("Intensity value")).toBeEnabled()

    fireEvent.click(screen.getByRole("button", { name: "Remove LUT film.cube" }))
    expect(ed().editSettings.lut.fileName).toBeNull()
    expect(ed().editSettings.lut.enabled).toBe(false)
    expect(labels()).toEqual(["LUT film.cube", "Removed LUT"])
    expect(screen.getByText("No LUT imported.")).toBeInTheDocument()
  })

  it("an unreadable LUT file is reported by name and not applied", async () => {
    lutImport.error = new Error("bad table")
    const { container } = render(<LutPanel />)
    pick(container, "broken.cube")
    await settle()
    expect(toasts()).toEqual(["error:Invalid LUT file:broken.cube could not be parsed as .cube or .3dl."])
    expect(ed().editSettings.lut.fileName).toBeFalsy()
  })

  it("a cancelled picker (no file) does nothing", async () => {
    const { container } = render(<LutPanel />)
    fireEvent.change(container.querySelector("input[type=file]")!, { target: { files: [] } })
    await settle()
    expect(labels()).toEqual([])
    expect(toasts()).toEqual([])
  })
})

describe("OpticsPanel", () => {
  it("the Lens profile switch turns the corrections on and off, one undo step each", () => {
    render(<OpticsPanel />)
    expect(screen.getByText("Enable lens profile to apply corrections.")).toBeInTheDocument()
    const lens = screen.getByRole("switch", { name: "Lens profile" })
    fireEvent.click(lens)
    expect(ed().editSettings.lensProfile.enabled).toBe(true)
    expect(screen.queryByText("Enable lens profile to apply corrections.")).toBeNull()
    fireEvent.click(lens)
    expect(ed().editSettings.lensProfile.enabled).toBe(false)
    expect(labels()).toEqual(["Lens Profile On", "Lens Profile Off"])
  })

  it("keeps the Lens sliders out of reach until the profile is on", () => {
    const { container } = render(<OpticsPanel />)
    // Lens and Defringe are both off: both slider groups are out of reach.
    expect(container.querySelectorAll("[inert]")).toHaveLength(2)
    fireEvent.click(screen.getByRole("switch", { name: "Lens profile" }))
    expect(container.querySelectorAll("[inert]")).toHaveLength(1)
  })

  it("Remove CA warns when the photo cannot be read", async () => {
    sampling.pixels = null
    render(<OpticsPanel />)
    fireEvent.click(screen.getByRole("button", { name: "Remove chromatic aberration" }))
    await settle()
    expect(toasts()).toEqual(["warning:Remove CA unavailable:Could not load image pixels."])
    expect(ed().editSettings.lensProfile.enabled).toBe(false)
  })

  it("Remove CA reports a failure with its message", async () => {
    sampling.error = new Error("no pixels")
    render(<OpticsPanel />)
    fireEvent.click(screen.getByRole("button", { name: "Remove chromatic aberration" }))
    await settle()
    expect(toasts()).toEqual(["error:Remove chromatic aberration failed:no pixels"])
  })

  it("Remove CA turns on the lens corrections and Defringe, keeping a Defringe amount already set", async () => {
    ed().setAdjustment("defringe.amount", 30)
    render(<OpticsPanel />)
    fireEvent.click(screen.getByRole("button", { name: "Remove chromatic aberration" }))
    await settle()
    const s = ed().editSettings
    expect(s.lensProfile.enabled).toBe(true)
    expect(s.defringe.enabled).toBe(true)
    expect(s.defringe.amount).toBe(30)
    expect(labels()).toEqual(["Remove Chromatic Aberration"])
    expect(toasts()).toEqual([
      `success:Chromatic aberration removed:CA R ${s.lensProfile.caRed}, B ${s.lensProfile.caBlue}`
    ])
  })

  it("Remove CA gives Defringe its default strength when it was at zero", async () => {
    render(<OpticsPanel />)
    fireEvent.click(screen.getByRole("button", { name: "Remove chromatic aberration" }))
    await settle()
    expect(ed().editSettings.defringe.amount).toBe(60)
  })

  it("on a phone shows Lens and Defringe as chips, and the Defringe switch works one undo step at a time", () => {
    render(<OpticsPanel compact />)
    expect(screen.getAllByRole("tab").map(t => t.textContent)).toEqual(["Lens", "Defringe"])
    act(() => screen.getByRole("tab", { name: "Defringe" }).focus())
    expect(screen.getByText("Enable defringe to remove purple/green colour fringing.")).toBeInTheDocument()
    fireEvent.click(screen.getByRole("switch", { name: "Enabled" }))
    expect(ed().editSettings.defringe.enabled).toBe(true)
    expect(labels()).toEqual(["Defringe On"])
    expect(screen.queryByText("Enable defringe to remove purple/green colour fringing.")).toBeNull()
  })
})
