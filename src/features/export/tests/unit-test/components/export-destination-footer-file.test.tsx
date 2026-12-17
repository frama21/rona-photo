/** The export dialog's destination, footer, file-name and file sections: what each offers for a device, and what a tap does. */
import { useState } from "react"
import { afterEach, describe, expect, it, vi } from "bun:test"
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react"
import { DestinationSection } from "@/features/export/components/DestinationSection"
import { ExportFooter } from "@/features/export/components/ExportFooter"
import { FileNameSection } from "@/features/export/components/FileNameSection"
import { FileSection } from "@/features/export/components/FileSection"
import { defaultSettings } from "@/features/export/helpers"
import type { ExportForm } from "@/features/export/types"

afterEach(() => {
  cleanup()
  vi.useRealTimers()
  vi.restoreAllMocks()
})

/** An option of an open list: Base UI selects on pointer down, then click. */
const choose = async (name: string | RegExp) => {
  const option = await screen.findByRole("option", { name })
  fireEvent.pointerDown(option)
  fireEvent.click(option)
}

const limits = (over: Record<string, unknown> = {}) =>
  ({ allowPng: true, maxBitDepth: 16, shareFirst: false, ...over }) as ExportForm["limits"]

describe("DestinationSection", () => {
  const base = () => ({
    canPickFolder: false,
    projectMode: "files" as ExportForm["projectMode"],
    destinationKind: "downloads" as ExportForm["destinationKind"],
    setDestinationKind: vi.fn(),
    exportFolder: null as ExportForm["exportFolder"],
    chooseFolder: vi.fn(async () => undefined),
    limits: limits()
  })

  it("offers only Downloads where nothing else is possible, with its help line", () => {
    render(<DestinationSection form={base()} />)
    expect(screen.getAllByRole("button").map(b => b.textContent)).toEqual(["Downloads"])
    expect(screen.getByText("Files go to your browser's download folder.")).toBeInTheDocument()
  })

  it("offers share, folder, same-as-source and downloads when the device and project allow, and reports the pick", () => {
    const form = {
      ...base(),
      canPickFolder: true,
      projectMode: "directory" as const,
      limits: limits({ shareFirst: true })
    }
    render(<DestinationSection form={form} />)
    expect(screen.getAllByRole("button").map(b => b.textContent)).toEqual([
      "Share / Save",
      "Folder",
      "Same as source",
      "Downloads"
    ])
    fireEvent.click(screen.getByRole("button", { name: "Same as source" }))
    expect(form.setDestinationKind).toHaveBeenCalledWith("source")
  })

  it("shows the folder row: a Choose button without a folder, and the name with Change once picked", () => {
    const form = { ...base(), canPickFolder: true, destinationKind: "folder" as const }
    const { rerender } = render(<DestinationSection form={form} />)
    expect(screen.getByText("No folder chosen yet")).toBeInTheDocument()
    fireEvent.click(screen.getByRole("button", { name: "Choose…" }))
    expect(form.chooseFolder).toHaveBeenCalledTimes(1)

    rerender(<DestinationSection form={{ ...form, exportFolder: { name: "Out" } as FileSystemDirectoryHandle }} />)
    expect(screen.getByText("Out").getAttribute("title")).toBe("Out")
    expect(screen.queryByText("No folder chosen yet")).toBeNull()
    fireEvent.click(screen.getByRole("button", { name: "Change…" }))
    expect(form.chooseFolder).toHaveBeenCalledTimes(2)
  })
})

describe("ExportFooter", () => {
  const form = (count: number, over: Record<string, unknown> = {}) =>
    ({
      settings: defaultSettings(85),
      records: Array.from({ length: count }, (_, i) => ({ id: `r${i}` })),
      limits: limits(over)
    }) as unknown as Pick<ExportForm, "settings" | "records" | "limits">

  it("describes the output and calls back for Cancel and Export", () => {
    const onCancel = vi.fn()
    const onExport = vi.fn()
    render(<ExportFooter form={form(2)} onCancel={onCancel} onExport={onExport} />)
    expect(screen.getByText(/^JPEG, /).textContent).toContain("2 photos")
    fireEvent.click(screen.getByRole("button", { name: "Cancel" }))
    fireEvent.click(screen.getByRole("button", { name: "Export" }))
    expect(onCancel).toHaveBeenCalledTimes(1)
    expect(onExport).toHaveBeenCalledTimes(1)
  })

  it("says where progress shows: the status bar, or the share sheet when sharing comes first", () => {
    const { container, rerender } = render(<ExportFooter form={form(1)} onCancel={vi.fn()} onExport={vi.fn()} />)
    expect(container.textContent).not.toContain("export sheet")
    rerender(<ExportFooter form={form(1, { shareFirst: true })} onCancel={vi.fn()} onExport={vi.fn()} />)
    expect(screen.getByText("Progress shows in the export sheet, so you can keep working.")).toBeInTheDocument()
  })

  it("disables Export with no photos, and ignores clicks while the destination is being asked for", () => {
    const onExport = vi.fn()
    const { rerender } = render(<ExportFooter form={form(0)} onCancel={vi.fn()} onExport={onExport} />)
    expect(screen.getByRole("button", { name: "Export" })).toBeDisabled()
    rerender(<ExportFooter form={form(1)} starting onCancel={vi.fn()} onExport={onExport} />)
    const busy = screen.getByRole("button", { name: "Export" })
    expect(busy.getAttribute("aria-busy")).toBe("true")
    fireEvent.click(busy)
    expect(onExport).not.toHaveBeenCalled()
  })
})

describe("FileNameSection", () => {
  it("edits the template, shows the preview, and hides it without photos", () => {
    const onChange = vi.fn()
    const { rerender } = render(
      <FileNameSection template="{OriginalName}" preview="a-1.jpg" onChange={onChange} />
    )
    fireEvent.change(screen.getByRole("textbox", { name: "File name" }), { target: { value: "x" } })
    expect(onChange).toHaveBeenCalledWith("x")
    expect(screen.getByText("a-1.jpg")).toBeInTheDocument()
    rerender(<FileNameSection template="{OriginalName}" preview={null} onChange={onChange} />)
    expect(screen.queryByText("Preview:")).toBeNull()
  })

  it("inserts a token at the cursor and returns focus with the caret after it", () => {
    const frames: FrameRequestCallback[] = []
    vi.spyOn(globalThis, "requestAnimationFrame").mockImplementation(cb => frames.push(cb))
    const Harness = () => {
      const [template, setTemplate] = useState("ab")
      return <FileNameSection template={template} preview={null} onChange={setTemplate} />
    }
    render(<Harness />)
    const input = screen.getByRole<HTMLInputElement>("textbox", { name: "File name" })
    input.setSelectionRange(1, 1)
    fireEvent.click(screen.getByRole("button", { name: "Insert {Date}" }))
    expect(input.value).toBe("a{Date}b")
    act(() => frames.forEach(f => f(0)))
    expect(document.activeElement === input).toBe(true)
    expect(input.selectionStart).toBe(7)
  })
})

describe("FileSection", () => {
  const form = (over: Record<string, unknown> = {}, lim: Record<string, unknown> = {}) => ({
    settings: { ...defaultSettings(85), ...over },
    update: vi.fn(),
    limits: limits(lim),
    presetMapped: false
  })

  it("offers PNG only where allowed, and changes the format by tap", () => {
    const f = form({}, { allowPng: false })
    const { rerender } = render(<FileSection form={f} />)
    expect(screen.queryByRole("button", { name: "PNG" })).toBeNull()
    fireEvent.click(screen.getByRole("button", { name: "TIFF" }))
    expect(f.update).toHaveBeenCalledWith("format", "tiff")
    rerender(<FileSection form={form()} />)
    expect(screen.getByRole("button", { name: "PNG" })).toBeInTheDocument()
  })

  it("notes a preset the device had to map", () => {
    const { rerender } = render(<FileSection form={form()} />)
    expect(screen.queryByRole("note")).toBeNull()
    rerender(<FileSection form={{ ...form(), presetMapped: true }} />)
    expect(screen.getByRole("note")).toBeInTheDocument()
  })

  it("JPEG shows the quality slider and its value; arrow keys update it", () => {
    const f = form({ quality: 60 })
    render(<FileSection form={f} />)
    const slider = screen.getByRole("slider", { name: "JPEG quality" })
    expect(slider.getAttribute("aria-valuenow")).toBe("60")
    expect(screen.getByText("60")).toBeInTheDocument()
    vi.useFakeTimers()
    vi.spyOn(window, "requestAnimationFrame").mockImplementation(cb => setTimeout(() => cb(0), 16) as never)
    fireEvent.keyDown(slider, { key: "ArrowRight" })
    fireEvent.keyUp(slider, { key: "ArrowRight" })
    act(() => void vi.advanceTimersByTime(20))
    expect(f.update).toHaveBeenCalledWith("quality", 61)
    expect(screen.queryByText("Bit depth")).toBeNull()
  })

  it("PNG offers a bit depth where 16-bit works, and the bit depth picks through the list", async () => {
    const f = form({ format: "png", bitDepth: 8 })
    render(<FileSection form={f} />)
    expect(screen.queryByRole("slider")).toBeNull()
    fireEvent.click(screen.getByRole("combobox", { name: "Bit depth" }))
    await choose(/16/)
    expect(f.update).toHaveBeenCalledWith("bitDepth", 16)
  })

  it("16-bit output carries its explanation", () => {
    const { container } = render(<FileSection form={form({ format: "png", bitDepth: 16 })} />)
    const withNote = container.textContent
    const { container: plain } = render(<FileSection form={form({ format: "png", bitDepth: 8 })} />)
    expect(withNote).not.toBe(plain.textContent)
  })

  it("PNG on an 8-bit-only device says so instead of offering a bit depth", () => {
    render(<FileSection form={form({ format: "png" }, { maxBitDepth: 8 })} />)
    expect(screen.getByText("This device exports 8-bit files to stay within its memory.")).toBeInTheDocument()
    expect(screen.queryByText("Bit depth")).toBeNull()
  })

  it("changes the colour space through the list, and explains that TIFF stays sRGB for another space", async () => {
    const f = form({ format: "tiff", colorSpace: "display-p3" })
    render(<FileSection form={f} />)
    expect(screen.getByText("TIFF exports stay sRGB — choose JPEG or PNG for Display P3")).toBeInTheDocument()
    fireEvent.click(screen.getByRole("combobox", { name: "Color space" }))
    await choose("Adobe RGB")
    expect(f.update).toHaveBeenCalledWith("colorSpace", "adobe-rgb")
  })
})
