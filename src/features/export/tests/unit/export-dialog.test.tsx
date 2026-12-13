import { afterEach, describe, expect, it, vi } from "vitest"
import { cleanup, fireEvent, render, screen } from "@testing-library/react"
import { PositionGrid } from "@/features/export/components/PositionGrid"
import { MetadataSection } from "@/features/export/components/MetadataSection"
import { mergeSettings, defaultSettings } from "@/features/export/helpers/export-form.helpers"
import { insertAtCursor } from "@/features/export/helpers/naming-token.helpers"
import { watermarkOrigin } from "@/core/export/helpers/export-watermark.helpers"
import { resolutionPpi } from "@/core/codecs/exif/helpers/extract-exif.helpers"
import type { ExportSettings, WatermarkSettings } from "@/shared/entities/preset"

afterEach(cleanup)

describe("PositionGrid", () => {
  it("offers nine positions, one checked, and picks by click", () => {
    const onChange = vi.fn()
    render(<PositionGrid value="bottom-right" onChange={onChange} />)
    const group = screen.getByRole("radiogroup", { name: "Watermark position" })
    expect(group).toBeInTheDocument()
    const radios = screen.getAllByRole("radio")
    expect(radios).toHaveLength(9)
    expect(screen.getByRole("radio", { name: "Bottom right" })).toHaveAttribute("aria-checked", "true")
    fireEvent.click(screen.getByRole("radio", { name: "Top center" }))
    expect(onChange).toHaveBeenCalledWith("top-center")
  })

  it("moves with the arrow keys and stops at the edges", () => {
    const onChange = vi.fn()
    render(<PositionGrid value="center" onChange={onChange} />)
    const middle = screen.getByRole("radio", { name: "Center" })
    fireEvent.keyDown(middle, { key: "ArrowUp" })
    expect(onChange).toHaveBeenLastCalledWith("top-center")
    fireEvent.keyDown(middle, { key: "ArrowLeft" })
    expect(onChange).toHaveBeenLastCalledWith("center-left")
    onChange.mockClear()
    fireEvent.keyDown(screen.getByRole("radio", { name: "Middle left" }), { key: "ArrowLeft" })
    expect(onChange).not.toHaveBeenCalled()
  })
})

describe("MetadataSection", () => {
  const settings = defaultSettings(85)
  it("always includes the copyright and offers two independent switches", () => {
    const update = vi.fn()
    const setCameraInfo = vi.fn()
    render(<MetadataSection form={{ settings, update, records: [], cameraInfo: true, setCameraInfo }} />)
    expect(screen.getByText("Always included")).toBeInTheDocument()
    fireEvent.click(screen.getByRole("switch", { name: "Camera info" }))
    expect(setCameraInfo).toHaveBeenCalledWith(false)
    fireEvent.click(screen.getByRole("switch", { name: "Location (GPS)" }))
    expect(update).toHaveBeenCalledWith("includeLocation", true)
  })
})

describe("export form helpers", () => {
  it("maps an old 'no metadata' setting to copyright only, and defaults sharpening to none", () => {
    expect(mergeSettings(85, { metadata: "none" } as Partial<ExportSettings>).metadata).toBe("copyright")
    expect(defaultSettings(85).sharpenFor).toBe("none")
  })

  it("inserts a naming token at the cursor", () => {
    expect(insertAtCursor("a-b", "{Date}", 2, 2)).toEqual({ value: "a-{Date}b", caret: 8 })
    expect(insertAtCursor("ab", "{Sequence}", null, null)).toEqual({ value: "ab{Sequence}", caret: 12 })
  })

  it.each([
    ["top-left", 10, 10],
    ["top-center", 45, 10],
    ["center", 45, 40],
    ["center-right", 80, 40],
    ["bottom-center", 45, 70],
    ["bottom-right", 80, 70]
  ] as Array<[WatermarkSettings["position"], number, number]>)("places %s on the 3×3 grid", (position, x, y) => {
    expect(watermarkOrigin(position, 100, 100, 10, 20, 10)).toEqual({ x, y })
  })

  it("reads PPI from EXIF resolution (inch or centimetre)", () => {
    expect(resolutionPpi([300, 1], 2)).toBe(300)
    expect(resolutionPpi(72, undefined)).toBe(72)
    expect(resolutionPpi([118, 1], 3)).toBe(300)
    expect(resolutionPpi(undefined, 2)).toBeUndefined()
    expect(resolutionPpi(0, 2)).toBeUndefined()
  })
})
