/** The phone's bottom toolbar, its docked sheet and the Edit tool row. */
import { afterEach, beforeEach, describe, expect, it, vi } from "bun:test"
import { cleanup, fireEvent, render, screen } from "@testing-library/react"
import { request } from "@/shared/events"
import { useDevelopUiStore, useEditorStore } from "../../../stores"
import { MobileToolbar } from "../../../components/MobileToolbar/MobileToolbar"
import { MobileSheet } from "../../../components/MobileToolbar/components/MobileSheet"
import { MobileEditTools } from "../../../components/MobileToolbar/components/MobileEditTools"
import { SECTIONS } from "../../../components/MobileToolbar/constants"

const ui = () => useDevelopUiStore.getState()

beforeEach(() => {
  useDevelopUiStore.setState(useDevelopUiStore.getInitialState(), true)
  useEditorStore.setState(useEditorStore.getInitialState(), true)
})
afterEach(cleanup)

describe("MobileToolbar", () => {
  it("lists the four sections with their names and none pressed while the sheet is closed", () => {
    render(<MobileToolbar activeSection="edit" onSectionChange={() => {}} />)
    expect(SECTIONS.map(s => s.id)).toEqual(["edit", "masks", "presets", "crop"])
    for (const name of ["Edit", "Masks", "Presets", "Crop"]) {
      expect(screen.getByRole("button", { name }).getAttribute("aria-pressed")).toBe("false")
    }
    // The names are visible and no title tooltip is set while the bar is full width.
    expect(screen.getByRole("button", { name: "Edit" }).getAttribute("title")).toBeNull()
  })

  it("opens the Edit sheet, reports the section and clears the viewer tool", () => {
    const onSectionChange = vi.fn<(id: string) => void>()
    useEditorStore.getState().setActiveTool("crop")
    render(<MobileToolbar activeSection="edit" onSectionChange={onSectionChange} />)
    fireEvent.click(screen.getByRole("button", { name: "Edit" }))
    expect(onSectionChange).toHaveBeenCalledWith("edit")
    expect(ui().mobileBottomSheet).toBe("tools")
    expect(useEditorStore.getState().activeTool).toBe("none")
    expect(screen.getByRole("button", { name: "Edit" }).getAttribute("aria-pressed")).toBe("true")
  })

  it("arms the crop tool when Crop opens, and shows icon-only buttons with titles while a sheet is open", () => {
    const onSectionChange = vi.fn<(id: string) => void>()
    const { rerender } = render(<MobileToolbar activeSection="edit" onSectionChange={onSectionChange} />)
    fireEvent.click(screen.getByRole("button", { name: "Crop" }))
    expect(useEditorStore.getState().activeTool).toBe("crop")
    expect(ui().mobileBottomSheet).toBe("tools")
    rerender(<MobileToolbar activeSection="crop" onSectionChange={onSectionChange} />)
    const crop = screen.getByRole("button", { name: "Crop" })
    expect(crop.getAttribute("aria-pressed")).toBe("true")
    expect(crop.getAttribute("title")).toBe("Crop")
    // Edit shares the tools sheet but is not the active section.
    expect(screen.getByRole("button", { name: "Edit" }).getAttribute("aria-pressed")).toBe("false")
  })

  it("opens the Masks and Presets sheets", () => {
    render(<MobileToolbar activeSection="edit" onSectionChange={() => {}} />)
    fireEvent.click(screen.getByRole("button", { name: "Masks" }))
    expect(ui().mobileBottomSheet).toBe("masks")
    fireEvent.click(screen.getByRole("button", { name: "Presets" }))
    expect(ui().mobileBottomSheet).toBe("presets")
  })

  it("closes the sheet and the crop tool when the open section is tapped again, still reporting it", () => {
    const onSectionChange = vi.fn<(id: string) => void>()
    ui().setMobileBottomSheet("tools")
    useEditorStore.getState().setActiveTool("crop")
    render(<MobileToolbar activeSection="crop" onSectionChange={onSectionChange} />)
    fireEvent.click(screen.getByRole("button", { name: "Crop" }))
    expect(ui().mobileBottomSheet).toBe("none")
    expect(useEditorStore.getState().activeTool).toBe("none")
    expect(onSectionChange).toHaveBeenCalledWith("crop")
  })

  it("closes the open sheet on browser Back", () => {
    ui().setMobileBottomSheet("masks")
    render(<MobileToolbar activeSection="edit" onSectionChange={() => {}} />)
    expect(request("back", undefined)).toBe(true)
    expect(ui().mobileBottomSheet).toBe("none")
    expect(request("back", undefined)).toBe(false)
  })
})

describe("MobileSheet", () => {
  it("renders nothing while closed", () => {
    const { container } = render(
      <MobileSheet open={false} label="Tools" scrollKey="a" onClose={() => {}}>
        body
      </MobileSheet>
    )
    expect(container.textContent).toBe("")
  })

  it("shows its content in a labelled non-modal region", () => {
    render(
      <MobileSheet open label="Tools" scrollKey="a" onClose={() => {}}>
        <p>sheet body</p>
      </MobileSheet>
    )
    const region = screen.getByRole("region", { name: "Tools" })
    expect(region.getAttribute("data-modal")).toBe("false")
    expect(region.textContent).toBe("sheet body")
  })

  it("closes on Escape unless the key was already handled, and stops listening when closed or hidden", () => {
    const onClose = vi.fn<() => void>()
    const { rerender, unmount } = render(
      <MobileSheet open label="Tools" scrollKey="a" onClose={onClose}>
        x
      </MobileSheet>
    )
    fireEvent.keyDown(document, { key: "a" })
    expect(onClose).not.toHaveBeenCalled()
    fireEvent.keyDown(document, { key: "Escape" })
    expect(onClose).toHaveBeenCalledTimes(1)
    const handled = new KeyboardEvent("keydown", { key: "Escape", cancelable: true })
    handled.preventDefault()
    document.dispatchEvent(handled)
    expect(onClose).toHaveBeenCalledTimes(1)

    rerender(
      <MobileSheet open hidden label="Tools" scrollKey="a" onClose={onClose}>
        x
      </MobileSheet>
    )
    fireEvent.keyDown(document, { key: "Escape" })
    expect(onClose).toHaveBeenCalledTimes(1)
    expect(document.querySelector("section")?.hidden).toBe(true)
    unmount()
    fireEvent.keyDown(document, { key: "Escape" })
    expect(onClose).toHaveBeenCalledTimes(1)
  })

  it("scrolls back to the top when the scroll key changes", () => {
    const scrollTo = vi.fn<(o: ScrollToOptions) => void>()
    const original = HTMLElement.prototype.scrollTo
    HTMLElement.prototype.scrollTo = scrollTo as never
    try {
      const { rerender } = render(
        <MobileSheet open label="Tools" scrollKey="a" onClose={() => {}}>
          x
        </MobileSheet>
      )
      scrollTo.mockClear()
      rerender(
        <MobileSheet open label="Tools" scrollKey="b" onClose={() => {}}>
          x
        </MobileSheet>
      )
      expect(scrollTo).toHaveBeenCalledWith({ top: 0 })
    } finally {
      HTMLElement.prototype.scrollTo = original
    }
  })
})

describe("MobileEditTools", () => {
  it("marks the active tool pressed and expanded, and reports a picked tool", () => {
    const onChange = vi.fn<(id: string) => void>()
    render(<MobileEditTools active="color" onChange={onChange} />)
    expect(screen.getByRole("toolbar", { name: "Edit" })).toBeTruthy()
    const color = screen.getByRole("button", { name: "Color" })
    expect(color.getAttribute("aria-pressed")).toBe("true")
    expect(color.getAttribute("aria-expanded")).toBe("true")
    const light = screen.getByRole("button", { name: "Light" })
    expect(light.getAttribute("aria-pressed")).toBe("false")
    expect(light.getAttribute("aria-expanded")).toBeNull()
    fireEvent.click(light)
    expect(onChange).toHaveBeenCalledWith("light")
  })

  it("reports the active tool as collapsed while its panel is tucked away and fades the highlight", () => {
    render(<MobileEditTools active="color" collapsed onChange={() => {}} />)
    expect(screen.getByRole("button", { name: "Color" }).getAttribute("aria-expanded")).toBe("false")
    const pill = document.querySelector("span[aria-hidden=true].absolute")
    expect(pill?.className).toContain("opacity-0")
  })

  it("scrolls the active tool into view and again when it changes", () => {
    const scrollIntoView = vi.fn<() => void>()
    const original = HTMLElement.prototype.scrollIntoView
    HTMLElement.prototype.scrollIntoView = scrollIntoView
    try {
      const { rerender } = render(<MobileEditTools active="light" onChange={() => {}} />)
      expect(scrollIntoView).toHaveBeenCalledTimes(1)
      rerender(<MobileEditTools active="detail" onChange={() => {}} />)
      expect(scrollIntoView).toHaveBeenCalledTimes(2)
    } finally {
      HTMLElement.prototype.scrollIntoView = original
    }
  })
})
