/** The section wrappers of the edit panel (Desktop, History, LUT) and the phone MobileToolPanel. */
import { afterEach, beforeEach, describe, expect, it } from "bun:test"
import { act, cleanup, render, screen } from "@testing-library/react"
import { mockModule } from "@/test/mock-module"
import { resetStore } from "@/test/store-test-utils"

// Panels that live in other slices (and load lazily) are stand-ins that say how they were asked for.
await mockModule("@/features/develop/components/history", () => ({
  HistoryPanel: ({ headless }: { headless?: boolean }) => <p>history-panel headless={String(!!headless)}</p>
}))
await mockModule("@/features/develop/components/presets", () => ({
  PresetsPanel: ({ compact }: { compact?: boolean }) => <p>presets-panel compact={String(!!compact)}</p>,
  LutGallery: () => <p>lut-gallery</p>,
  ProfileGallery: () => <p>profile-gallery</p>,
  ProfilePanel: () => <p>profile-panel</p>
}))
await mockModule("@/features/develop/components/masking", () => ({
  MaskingPanel: () => <p>masking-panel</p>
}))

const { useEditorStore } = await import("../../../../../stores")
const { DesktopSection } = await import("../../../components/DesktopSection")
const { HistorySection } = await import("../../../components/HistorySection")
const { LutSection } = await import("../../../components/LutSection")
const { MobileToolPanel } = await import("../../../components/MobileToolPanel")

beforeEach(() => {
  resetStore(["a"])
  useEditorStore.setState(useEditorStore.getInitialState(), true)
  useEditorStore.getState().openInEditor("a")
})
afterEach(cleanup)

describe("DesktopSection", () => {
  it("Color is the composed section: the basics with Color mix and Grading as collapsed groups", () => {
    render(<DesktopSection value="color" />)
    expect(screen.getByRole("slider", { name: "Temp" })).toBeInTheDocument()
    expect(screen.getByRole("button", { name: "Color mix" })).toBeInTheDocument()
    expect(screen.getByRole("button", { name: "Grading" })).toBeInTheDocument()
  })

  it("any other section is its own panel, not compact", () => {
    render(<DesktopSection value="effects" />)
    expect(screen.getAllByRole("heading").map(h => h.textContent)).toEqual(["Vignette", "Grain"])
  })
})

describe("HistorySection", () => {
  it("is headless on a phone, where the sheet already has a title", () => {
    render(<HistorySection compact />)
    expect(screen.getByText("history-panel headless=true")).toBeInTheDocument()
  })

  it("keeps the panel's own header on desktop", () => {
    render(<HistorySection compact={false} />)
    expect(screen.getByText("history-panel headless=false")).toBeInTheDocument()
  })
})

describe("LutSection", () => {
  it("is the gallery strip on a phone, shown after a fallback while it loads", async () => {
    render(<LutSection compact />)
    expect(await screen.findByText("lut-gallery")).toBeInTheDocument()
  })

  it("is the LUT controls on desktop", () => {
    render(<LutSection compact={false} />)
    expect(screen.getByText("No LUT imported.")).toBeInTheDocument()
    expect(screen.queryByText("lut-gallery")).toBeNull()
  })
})

describe("MobileToolPanel", () => {
  const slideFrom = (c: HTMLElement) => (c.firstElementChild as HTMLElement).style.getPropertyValue("--sub-from")

  it("shows an Edit tool's panel and slides it in from the side the tool sits on", () => {
    const { container, rerender } = render(<MobileToolPanel activeSection="color" />)
    expect(screen.getByRole("slider", { name: "Temp" })).toBeInTheDocument()
    expect(slideFrom(container)).toBe("14px")
    rerender(<MobileToolPanel activeSection="effects" />)
    expect(screen.getByRole("slider", { name: "Clarity" })).toBeInTheDocument()
    expect(slideFrom(container)).toBe("14px")
    rerender(<MobileToolPanel activeSection="light" />)
    expect(screen.getByRole("slider", { name: "Exposure" })).toBeInTheDocument()
    expect(slideFrom(container)).toBe("-14px")
  })

  it("a tab with one panel shows it bare, unknown ids fall back to the Masks tab", () => {
    const { rerender } = render(<MobileToolPanel activeSection="masks" />)
    expect(screen.getByText("masking-panel")).toBeInTheDocument()
    rerender(<MobileToolPanel activeSection="somewhere-else" />)
    expect(screen.getByText("masking-panel")).toBeInTheDocument()
  })

  it("the Presets tab holds Presets, LUT and History as chips, one at a time", async () => {
    render(<MobileToolPanel activeSection="presets" />)
    expect(screen.getAllByRole("tab").map(t => t.textContent)).toEqual(["Presets", "LUT", "History"])
    expect(await screen.findByText("presets-panel compact=true")).toBeInTheDocument()
    act(() => screen.getByRole("tab", { name: "History" }).focus())
    expect(screen.getByText("history-panel headless=true")).toBeInTheDocument()
    expect(screen.queryByText("presets-panel compact=true")).toBeNull()
  })

  it("the Crop tab arms the crop tool for Crop and disarms it for Geometry", () => {
    render(<MobileToolPanel activeSection="crop" />)
    expect(screen.getAllByRole("tab").map(t => t.textContent)).toEqual(["Crop", "Geometry"])
    act(() => screen.getByRole("tab", { name: "Geometry" }).focus())
    expect(useEditorStore.getState().activeTool).toBe("none")
    expect(screen.getByRole("button", { name: "Guided" })).toBeInTheDocument()
    act(() => screen.getByRole("tab", { name: "Crop" }).focus())
    expect(useEditorStore.getState().activeTool).toBe("crop")
  })
})
