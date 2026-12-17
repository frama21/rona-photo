/** The export dialog's sections: preset menu, select/slider rows, size, sharpening, watermark row, editor and preview. */
import { afterEach, beforeEach, describe, expect, it, vi } from "bun:test"
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react"
import { mockModule } from "@/test/mock-module"
import { stubGlobal, unstubAllGlobals } from "@/test/globals"
import { makeImageRecord } from "@/test/factories"
import type { ExportSettings, WatermarkSettings } from "@/core/entities/preset"

const thumbs = new Map<string, string | null>()
await mockModule("@/shared/services/catalog", async real => ({
  ...real,
  useThumbnail: (image: { id: string }) => thumbs.get(image.id) ?? null
}))
const bitmapFromUrl = vi.fn<(url: string) => Promise<ImageBitmap>>()
await mockModule("@/features/export/services", async real => ({ ...real, bitmapFromUrl }))

import {
  PresetMenu,
  SelectRow,
  SharpeningSection,
  SizeSection,
  SliderRow,
  WatermarkEditorView,
  WatermarkPreview,
  WatermarkRow
} from "@/features/export/components"
import { defaultSettings } from "@/features/export/helpers"

afterEach(() => {
  cleanup()
  unstubAllGlobals()
  thumbs.clear()
  bitmapFromUrl.mockReset()
})

/** Picks an option of an open Base UI select: the item commits on a click that follows a pointer press. */
const choose = async (name: string) => {
  const option = await screen.findByRole("option", { name })
  fireEvent.pointerDown(option)
  fireEvent.click(option)
}

const settingsWith = (over: Partial<ExportSettings> = {}, wm: Partial<WatermarkSettings> = {}): ExportSettings => {
  const base = defaultSettings(85)
  return { ...base, ...over, watermark: { ...base.watermark, ...wm } }
}

describe("PresetMenu", () => {
  const presets = [
    { id: "p1", name: "Web", settings: defaultSettings(70) },
    { id: "p2", name: "Print", settings: defaultSettings(95) }
  ]
  const formOf = (over: Record<string, unknown> = {}) => ({
    exportPresets: presets,
    presetId: "",
    applyPreset: vi.fn<(id: string) => void>(),
    savePreset: vi.fn<() => Promise<void>>().mockResolvedValue(undefined),
    deletePreset: vi.fn<() => void>(),
    ...over
  })

  it("shows Custom for no active preset and applies the chosen preset", async () => {
    const form = formOf()
    render(<PresetMenu form={form} />)
    const trigger = screen.getByRole("button", { name: /Preset:/ })
    expect(trigger.textContent).toContain("Custom")
    fireEvent.click(trigger)
    fireEvent.click(await screen.findByRole("menuitem", { name: "Print" }))
    expect(form.applyPreset).toHaveBeenCalledWith("p2")
    // no preset active: nothing to delete
    expect(screen.queryByRole("menuitem", { name: /Delete preset/ })).toBeNull()
  })

  it("names the active preset and offers to delete it", async () => {
    const form = formOf({ presetId: "p1" })
    render(<PresetMenu form={form} />)
    const trigger = screen.getByRole("button", { name: /Preset:/ })
    expect(trigger.textContent).toContain("Web")
    fireEvent.click(trigger)
    fireEvent.click(await screen.findByRole("menuitem", { name: "Delete preset “Web”" }))
    expect(form.deletePreset).toHaveBeenCalledTimes(1)
  })

  it("saves the current settings from the menu", async () => {
    const form = formOf()
    render(<PresetMenu form={form} />)
    fireEvent.click(screen.getByRole("button", { name: /Preset:/ }))
    fireEvent.click(await screen.findByRole("menuitem", { name: "Save current settings as preset…" }))
    expect(form.savePreset).toHaveBeenCalledTimes(1)
  })

  it("says so when no preset is saved yet", async () => {
    render(<PresetMenu form={formOf({ exportPresets: [] })} />)
    fireEvent.click(screen.getByRole("button", { name: /Preset:/ }))
    const empty = await screen.findByRole("menuitem", { name: "No presets saved yet" })
    expect(empty.getAttribute("aria-disabled")).toBe("true")
  })
})

describe("SelectRow", () => {
  it("labels the select, shows the current option and reports the chosen value", async () => {
    const onChange = vi.fn<(v: "a" | "b") => void>()
    render(
      <SelectRow<"a" | "b">
        id="row"
        label="Letter"
        value="a"
        options={[
          { value: "a", label: "Alpha" },
          { value: "b", label: "Beta" }
        ]}
        onChange={onChange}
      />
    )
    const trigger = screen.getByRole("combobox", { name: "Letter" })
    expect(trigger.textContent).toContain("Alpha")
    fireEvent.click(trigger)
    await choose("Beta")
    expect(onChange).toHaveBeenCalledWith("b")
  })
})

/** A slider reports its value on the next frame: run frames by hand. */
const useFrames = () => {
  beforeEach(() => {
    vi.useFakeTimers()
    vi.spyOn(window, "requestAnimationFrame").mockImplementation(
      cb => setTimeout(() => cb(0), 16) as unknown as number
    )
    vi.spyOn(window, "cancelAnimationFrame").mockImplementation(id => clearTimeout(id))
  })
  afterEach(() => {
    vi.useRealTimers()
    vi.restoreAllMocks()
  })
}
const frame = () => act(() => void vi.advanceTimersByTime(20))
const press = (el: HTMLElement, key: string) => {
  fireEvent.keyDown(el, { key })
  fireEvent.keyUp(el, { key })
  frame()
}

describe("SliderRow", () => {
  useFrames()
  it("shows the value with its suffix and reports keyboard changes", () => {
    const onChange = vi.fn<(v: number) => void>()
    render(
      <SliderRow
        id="s"
        label="Opacity"
        ariaLabel="Opacity slider"
        value={40}
        min={0}
        max={100}
        suffix="%"
        onChange={onChange}
      />
    )
    expect(screen.getByText("40%")).toBeInTheDocument()
    const slider = screen.getByRole("slider", { name: "Opacity slider" })
    expect(slider.getAttribute("aria-valuenow")).toBe("40")
    press(slider, "ArrowRight")
    expect(onChange).toHaveBeenCalledWith(41)
  })

  it("shows the bare number when there is no suffix", () => {
    render(
      <SliderRow id="s" label="Size" ariaLabel="Size slider" value={7} min={1} max={20} onChange={() => {}} />
    )
    expect(screen.getByText("7")).toBeInTheDocument()
  })
})

describe("SharpeningSection", () => {
  it("shows the current target and updates sharpenFor from the list", async () => {
    const update = vi.fn()
    render(<SharpeningSection form={{ settings: settingsWith({ sharpenFor: "matte" }), update }} />)
    const trigger = screen.getByRole("combobox", { name: "Sharpen for" })
    expect(trigger.textContent).toContain("Matte")
    fireEvent.click(trigger)
    await choose("Screen")
    expect(update).toHaveBeenCalledWith("sharpenFor", "screen")
  })
})

describe("SizeSection", () => {
  it("keeps the original size: no value field, and the output size is spelled out", () => {
    render(
      <SizeSection
        form={{
          settings: settingsWith({ resizeMode: "original" }),
          update: vi.fn(),
          outputSize: { width: 6000, height: 4000 }
        }}
      />
    )
    expect(screen.queryByRole("spinbutton")).toBeNull()
    expect(screen.getByText("Output ≈ 6000 × 4000 px").getAttribute("aria-live")).toBe("polite")
  })

  it("omits the output line when there is no photo", () => {
    render(
      <SizeSection
        form={{ settings: settingsWith({ resizeMode: "original" }), update: vi.fn(), outputSize: null }}
      />
    )
    expect(screen.queryByText(/Output/)).toBeNull()
  })

  it("edits pixels for an edge resize and rounds what is typed", () => {
    const update = vi.fn()
    render(
      <SizeSection
        form={{ settings: settingsWith({ resizeMode: "long-edge", resizeValue: 2048 }), update, outputSize: null }}
      />
    )
    const input = screen.getByRole("spinbutton", { name: "Target size in pixels" })
    expect((input as HTMLInputElement).value).toBe("2048")
    expect(input.getAttribute("min")).toBe("16")
    fireEvent.change(input, { target: { value: "1500.6" } })
    expect(update).toHaveBeenCalledWith("resizeValue", 1501)
  })

  it("edits megapixels stored in hundredths", () => {
    const update = vi.fn()
    render(
      <SizeSection
        form={{ settings: settingsWith({ resizeMode: "megapixels", resizeValue: 250 }), update, outputSize: null }}
      />
    )
    const input = screen.getByRole("spinbutton", { name: "Target megapixels" })
    expect((input as HTMLInputElement).value).toBe("2.5")
    expect(input.getAttribute("step")).toBe("0.1")
    fireEvent.change(input, { target: { value: "3.2" } })
    expect(update).toHaveBeenCalledWith("resizeValue", 320)
  })

  it("changes the resize mode from the list", async () => {
    const update = vi.fn()
    render(<SizeSection form={{ settings: settingsWith({ resizeMode: "original" }), update, outputSize: null }} />)
    fireEvent.click(screen.getByRole("combobox", { name: "Resize" }))
    await choose("Width")
    expect(update).toHaveBeenCalledWith("resizeMode", "width")
  })
})

describe("WatermarkRow", () => {
  const formOf = (settings: ExportSettings, over: Record<string, unknown> = {}) => ({
    settings,
    updateWatermark: vi.fn(),
    watermarkKind: settings.watermark.kind ?? "text",
    logoUrl: null,
    setView: vi.fn(),
    ...over
  })

  it("switches the watermark on and off", () => {
    const form = formOf(settingsWith({}, { enabled: false }))
    render(<WatermarkRow form={form as never} />)
    expect(screen.queryByRole("button", { name: "Edit the watermark" })).toBeNull()
    fireEvent.click(screen.getByRole("switch", { name: "Watermark" }))
    expect(form.updateWatermark).toHaveBeenCalledWith("enabled", true)
  })

  it("names the text and position, and Edit opens the editor view", () => {
    const form = formOf(settingsWith({}, { enabled: true, text: " © Me ", position: "top-left" }))
    render(<WatermarkRow form={form as never} />)
    expect(screen.getByText("© Me")).toBeInTheDocument()
    expect(screen.getByText("Top left")).toBeInTheDocument()
    fireEvent.click(screen.getByRole("button", { name: "Edit the watermark" }))
    expect(form.setView).toHaveBeenCalledWith("watermark")
  })

  it("says there is no text yet for a blank text watermark", () => {
    render(<WatermarkRow form={formOf(settingsWith({}, { enabled: true, text: "  " })) as never} />)
    expect(screen.getByText("No text yet")).toBeInTheDocument()
  })

  it("shows the logo thumbnail of a graphic watermark", () => {
    const form = formOf(settingsWith({}, { enabled: true, kind: "image", imageRef: "logo" }), {
      logoUrl: "blob:logo"
    })
    const { container } = render(<WatermarkRow form={form as never} />)
    expect(screen.getByText("Graphic")).toBeInTheDocument()
    expect(container.querySelector("img")?.getAttribute("src")).toBe("blob:logo")
  })

  it("shows a placeholder icon and 'no logo' while a graphic watermark has no logo", () => {
    const form = formOf(settingsWith({}, { enabled: true, kind: "image", imageRef: null }))
    const { container } = render(<WatermarkRow form={form as never} />)
    expect(screen.getByText("No logo chosen yet")).toBeInTheDocument()
    expect(container.querySelector("img")).toBeNull()
  })
})

describe("WatermarkPreview", () => {
  const record = makeImageRecord("a", { fileName: "beach.jpg" })

  it("draws the canvas, named after the photo, and picks a position from the dots", () => {
    const onPosition = vi.fn()
    render(
      <WatermarkPreview
        record={record}
        settings={settingsWith({}, { position: "center" })}
        onPosition={onPosition}
      />
    )
    const canvas = screen.getByRole("img", { name: "Watermark preview on beach.jpg" })
    expect(canvas.tagName).toBe("CANVAS")
    expect(screen.getByRole("radio", { name: "Center" }).getAttribute("aria-checked")).toBe("true")
    fireEvent.click(screen.getByRole("radio", { name: "Top right" }))
    expect(onPosition).toHaveBeenCalledWith("top-right")
  })

  it("reads the thumbnail into the preview once it is available", async () => {
    thumbs.set("a", "blob:thumb")
    bitmapFromUrl.mockRejectedValue(new Error("no decode here"))
    render(<WatermarkPreview record={record} settings={settingsWith()} onPosition={() => {}} />)
    await act(async () => {})
    expect(bitmapFromUrl).toHaveBeenCalledWith("blob:thumb")
  })
})

describe("WatermarkEditorView", () => {
  useFrames()
  const formOf = (settings: ExportSettings, over: Record<string, unknown> = {}) => ({
    settings,
    records: [makeImageRecord("a", { fileName: "beach.jpg" })],
    updateWatermark: vi.fn(),
    watermarkKind: settings.watermark.kind ?? "text",
    logoUrl: null,
    handleLogoUpload: vi.fn<(file: File) => Promise<void>>().mockResolvedValue(undefined),
    setView: vi.fn(),
    ...over
  })

  it("focuses Back on open and returns to the settings", () => {
    const form = formOf(settingsWith({}, { text: "hi" }))
    render(<WatermarkEditorView form={form as never} />)
    const back = screen.getByRole("button", { name: "Back" })
    expect(document.activeElement === back).toBe(true)
    fireEvent.click(back)
    expect(form.setView).toHaveBeenCalledWith("main")
  })

  it("edits the text and shows the preview of the first photo", () => {
    const form = formOf(settingsWith({}, { text: "hi" }))
    render(<WatermarkEditorView form={form as never} />)
    expect(screen.getByRole("img", { name: "Watermark preview on beach.jpg" })).toBeInTheDocument()
    const input = screen.getByRole("textbox", { name: "Watermark text" })
    expect((input as HTMLInputElement).value).toBe("hi")
    fireEvent.change(input, { target: { value: "© Me" } })
    expect(form.updateWatermark).toHaveBeenCalledWith("text", "© Me")
  })

  it("has no preview when there is no photo", () => {
    render(<WatermarkEditorView form={formOf(settingsWith(), { records: [] }) as never} />)
    expect(screen.queryByRole("img", { name: /Watermark preview on/ })).toBeNull()
  })

  it("switches to a graphic watermark with the type control", () => {
    const form = formOf(settingsWith())
    render(<WatermarkEditorView form={form as never} />)
    fireEvent.click(screen.getByRole("button", { name: "Graphic" }))
    expect(form.updateWatermark).toHaveBeenCalledWith("kind", "image")
  })

  it("sets opacity and scale with their sliders (text scale tops out at 20)", () => {
    const form = formOf(settingsWith({}, { opacity: 50, scale: 3 }))
    render(<WatermarkEditorView form={form as never} />)
    press(screen.getByRole("slider", { name: "Watermark opacity" }), "ArrowRight")
    expect(form.updateWatermark).toHaveBeenCalledWith("opacity", 51)
    const scale = screen.getByRole("slider", { name: "Watermark scale" })
    expect(scale.getAttribute("aria-valuemax")).toBe("20")
    press(scale, "ArrowRight")
    expect(form.updateWatermark).toHaveBeenCalledWith("scale", 4)
  })

  it("graphic: offers Choose logo, opens the file picker and uploads the picked file", () => {
    const form = formOf(settingsWith({}, { kind: "image", imageRef: null }))
    const { container } = render(<WatermarkEditorView form={form as never} />)
    expect(screen.getByRole("slider", { name: "Watermark size" }).getAttribute("aria-valuemax")).toBe("50")
    expect(screen.queryByRole("button", { name: "Remove" })).toBeNull()
    const input = container.querySelector<HTMLInputElement>('input[type="file"]')!
    const click = vi.fn()
    input.click = click
    fireEvent.click(screen.getByRole("button", { name: "Choose logo…" }))
    expect(click).toHaveBeenCalledTimes(1)
    const file = new File(["x"], "logo.png", { type: "image/png" })
    fireEvent.change(input, { target: { files: [file] } })
    expect(form.handleLogoUpload).toHaveBeenCalledWith(file)
  })

  it("graphic: ignores a file picker closed without a file", () => {
    const form = formOf(settingsWith({}, { kind: "image", imageRef: null }))
    const { container } = render(<WatermarkEditorView form={form as never} />)
    fireEvent.change(container.querySelector<HTMLInputElement>('input[type="file"]')!, { target: { files: [] } })
    expect(form.handleLogoUpload).not.toHaveBeenCalled()
  })

  it("graphic with a logo: shows it, offers Replace and Remove", () => {
    stubGlobal("URL", URL)
    const form = formOf(settingsWith({}, { kind: "image", imageRef: "logo-1" }), { logoUrl: "blob:logo" })
    const { container } = render(<WatermarkEditorView form={form as never} />)
    expect(container.querySelector('img[src="blob:logo"]')).not.toBeNull()
    expect(screen.getByRole("button", { name: "Replace…" })).toBeInTheDocument()
    fireEvent.click(screen.getByRole("button", { name: "Remove" }))
    expect(form.updateWatermark).toHaveBeenCalledWith("imageRef", null)
  })
})
