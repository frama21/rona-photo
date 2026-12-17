/** The desktop adjustment panel (accordion, tool panels, crop arming, footer) and the phone's compact form. */
import { describe, it, expect, afterEach, beforeEach, vi } from "bun:test"
import { mockModule } from "@/test/mock-module"
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react"

const confirmDialog = vi.fn(async (_o: unknown) => true)
const promptDialog = vi.fn(async (_o: unknown): Promise<string | null> => "Before sunset")
await mockModule("@/shared/components/ui", () => ({ confirmDialog, promptDialog }))
const dev = "@/features/develop/components"
await mockModule(`${dev}/histogram`, () => ({ HistogramWidget: () => <p>histogram</p> }))
await mockModule(`${dev}/ToolRail`, () => ({ ToolRail: () => <p>tool rail</p> }))
await mockModule(`${dev}/edit-panel/components/MobileToolPanel`, () => ({
  MobileToolPanel: (p: { activeSection: string }) => <p>mobile tools {p.activeSection}</p>
}))
await mockModule(`${dev}/edit-panel/components/DesktopSection`, () => ({
  DesktopSection: (p: { value: string }) => <p>section body {p.value}</p>
}))
await mockModule(`${dev}/edit-panel/components/RegistryPanel`, () => ({
  RegistryPanel: (p: { value: string; compact: boolean }) => <p>registry {`${p.value}/${p.compact}`}</p>
}))
await mockModule(`${dev}/edit-panel/components/panels`, () => ({
  ResetPanelButton: (p: { panel: string }) => <button type="button">reset panel {p.panel}</button>
}))

import { useAppStore } from "@/app/stores"
import { getSnapshot, dismissToast } from "@/shared/components/ui/services/toast.service"
import { resetStore } from "@/test/store-test-utils"
import { useDevelopUiStore, useEditorStore } from "../../../stores"
import { AdjustmentPanel } from "../../../components/edit-panel/components/AdjustmentPanel"

const ed = () => useEditorStore.getState()
const ui = () => useAppStore.getState().ui
const record = () => useAppStore.getState().catalog.images.find(i => i.id === "a")!
const trigger = (name: string) => screen.getByRole("button", { name })
const expanded = (name: string) => trigger(name).getAttribute("aria-expanded")

beforeEach(() => {
  resetStore(["a"])
  useEditorStore.setState(useEditorStore.getInitialState(), true)
  ed().openInEditor("a")
  act(() => ui().setOpenPanels([]))
  useDevelopUiStore.setState({ rawPreview: "none" })
  confirmDialog.mockClear()
  promptDialog.mockClear()
  promptDialog.mockImplementation(async () => "Before sunset")
})
afterEach(() => {
  cleanup()
  vi.useRealTimers()
  vi.restoreAllMocks()
  getSnapshot().forEach(i => dismissToast(i.id))
})

describe("AdjustmentPanel on desktop", () => {
  it("is the Adjustments landmark with the histogram, the tool rail and the Edit sections collapsed", () => {
    render(<AdjustmentPanel />)
    expect(screen.getByRole("complementary", { name: "Adjustments" })).toBeTruthy()
    expect(screen.getByText("histogram")).toBeTruthy()
    expect(screen.getByText("tool rail")).toBeTruthy()
    for (const name of ["Light", "Color", "Effects", "Detail", "Optics", "Healing", "Profile"])
      expect(expanded(name)).toBe("false")
    expect(screen.queryByRole("button", { name: "Crop" })).toBeNull()
  })

  it("opens one section at a time, remembers it in the store and closes it again", () => {
    render(<AdjustmentPanel />)
    fireEvent.click(trigger("Light"))
    expect(ui().openPanels).toEqual(["light"])
    expect(expanded("Light")).toBe("true")
    expect(screen.getByText("section body light")).toBeTruthy()
    fireEvent.click(trigger("Color"))
    expect(ui().openPanels).toEqual(["color"])
    expect(expanded("Light")).toBe("false")
    fireEvent.click(trigger("Color"))
    expect(ui().openPanels).toEqual([])
  })

  it("scrolls a newly opened section into view once its animation is done, but not on collapse", () => {
    vi.useFakeTimers()
    const scrollIntoView = vi.fn()
    Element.prototype.scrollIntoView = scrollIntoView
    render(<AdjustmentPanel />)
    fireEvent.click(trigger("Detail"))
    expect(scrollIntoView).not.toHaveBeenCalled()
    act(() => void vi.advanceTimersByTime(250))
    expect(scrollIntoView).toHaveBeenCalledTimes(1)
    expect(scrollIntoView.mock.calls[0]?.[0]).toMatchObject({ block: "nearest" })
    fireEvent.click(trigger("Detail"))
    act(() => void vi.advanceTimersByTime(250))
    expect(scrollIntoView).toHaveBeenCalledTimes(1)
  })

  it("drops the pending scroll when the panel unmounts first", () => {
    vi.useFakeTimers()
    const scrollIntoView = vi.fn()
    Element.prototype.scrollIntoView = scrollIntoView
    const { unmount } = render(<AdjustmentPanel />)
    fireEvent.click(trigger("Optics"))
    unmount()
    act(() => void vi.advanceTimersByTime(250))
    expect(scrollIntoView).not.toHaveBeenCalled()
  })

  it("is inert and dimmed while a cold RAW shows its preview, and live again after", () => {
    act(() => useDevelopUiStore.setState({ rawPreview: "jpeg" }))
    render(<AdjustmentPanel />)
    const panel = screen.getByRole("complementary", { name: "Adjustments", hidden: true })
    expect(panel.hasAttribute("inert")).toBe(true)
    expect(panel.className).toContain("opacity-50")
    act(() => useDevelopUiStore.setState({ rawPreview: "none" }))
    expect(panel.hasAttribute("inert")).toBe(false)
    expect(panel.className).not.toContain("opacity-50")
  })

  describe("Crop (a live viewer tool)", () => {
    it("opening the Crop panel arms the crop tool and shows Crop with its reset and Geometry", () => {
      render(<AdjustmentPanel />)
      act(() => ui().setOpenPanels(["crop"]))
      expect(ed().activeTool).toBe("crop")
      expect(screen.getByRole("heading", { name: "Crop" })).toBeTruthy()
      expect(screen.getByText("registry crop/false")).toBeTruthy()
      expect(screen.getByText("reset panel crop")).toBeTruthy()
      expect(screen.queryByText("tool rail")).not.toBeNull()
      expect(screen.queryByRole("button", { name: "Light" })).toBeNull()
    })

    it("closing the Crop panel commits the crop and disarms the tool", () => {
      render(<AdjustmentPanel />)
      act(() => ui().setOpenPanels(["crop"]))
      act(() => ui().setOpenPanels([]))
      expect(ed().activeTool).toBe("none")
      expect(record().history.map(h => h.label)).toEqual(["Crop"])
      expect(expanded("Light")).toBe("false")
    })

    it("arming the crop tool elsewhere (the R shortcut) opens the Crop panel", () => {
      render(<AdjustmentPanel />)
      act(() => ed().setActiveTool("crop"))
      expect(ui().openPanels).toEqual(["crop"])
    })

    it("leaving the crop tool elsewhere (Enter or Escape on the overlay) closes the Crop panel", () => {
      render(<AdjustmentPanel />)
      act(() => ui().setOpenPanels(["crop"]))
      act(() => ed().setActiveTool("none"))
      expect(ui().openPanels).toEqual([])
    })

    it("Geometry commits the crop while open and re-arms the grid when closed, keeping the Crop panel", () => {
      render(<AdjustmentPanel />)
      act(() => ui().setOpenPanels(["crop"]))
      fireEvent.click(trigger("Geometry"))
      expect(ed().activeTool).toBe("none")
      expect(record().history.map(h => h.label)).toEqual(["Crop"])
      expect(ui().openPanels).toEqual(["crop"])
      expect(screen.getByText("registry geometry/false")).toBeTruthy()
      fireEvent.click(trigger("Geometry"))
      expect(ed().activeTool).toBe("crop")
      expect(ui().openPanels).toEqual(["crop"])
    })
  })

  it("Masking and Presets open as tool panels without a crop reset", () => {
    render(<AdjustmentPanel />)
    act(() => ui().setOpenPanels(["masking"]))
    expect(screen.getByRole("heading", { name: "Masking" })).toBeTruthy()
    expect(screen.getByText("registry masking/false")).toBeTruthy()
    expect(screen.queryByText(/reset panel/)).toBeNull()
    expect(screen.queryByRole("button", { name: "Geometry" })).toBeNull()
    act(() => ui().setOpenPanels(["presets"]))
    expect(screen.getByRole("heading", { name: "Presets" })).toBeTruthy()
    expect(ed().activeTool).toBe("none")
  })

  describe("footer", () => {
    it("Reset all asks first, then resets every setting as one history step", async () => {
      act(() => ed().setAdjustment("exposure", 1))
      render(<AdjustmentPanel />)
      confirmDialog.mockImplementationOnce(async () => false)
      fireEvent.click(trigger("Reset all"))
      await act(async () => {})
      expect(ed().editSettings.exposure).toBe(1)
      fireEvent.click(trigger("Reset all"))
      await act(async () => {})
      expect(confirmDialog.mock.calls[0]?.[0]).toMatchObject({ destructive: true })
      expect(ed().editSettings.exposure).toBe(0)
      expect(record().history.map(h => h.label)).toEqual(["Reset All"])
    })

    it("Snapshot saves the current look under the typed name and says so", async () => {
      render(<AdjustmentPanel />)
      fireEvent.click(trigger("Snapshot"))
      await act(async () => {})
      expect(record().snapshots.map(s => s.name)).toEqual(["Before sunset"])
      expect(getSnapshot().map(i => i.title)).toEqual(['Snapshot "Before sunset" created'])
    })

    it("Snapshot does nothing when the name prompt is cancelled", async () => {
      promptDialog.mockImplementation(async () => null)
      render(<AdjustmentPanel />)
      fireEvent.click(trigger("Snapshot"))
      await act(async () => {})
      expect(record().snapshots).toEqual([])
      expect(getSnapshot()).toHaveLength(0)
    })
  })
})

describe("AdjustmentPanel compact (phone sheet)", () => {
  it("shows the section's tool panel, Light by default, instead of the accordion", () => {
    const { rerender } = render(<AdjustmentPanel compact />)
    expect(screen.getByText("mobile tools light")).toBeTruthy()
    expect(screen.queryByRole("complementary")).toBeNull()
    expect(screen.queryByText("histogram")).toBeNull()
    rerender(<AdjustmentPanel compact activeSection="color" />)
    expect(screen.getByText("mobile tools color")).toBeTruthy()
  })

  it("does not arm or commit the crop tool from the open-section state", () => {
    ed().setActiveTool("crop")
    render(<AdjustmentPanel compact />)
    expect(ed().activeTool).toBe("crop")
    expect(record().history).toHaveLength(0)
  })

  it("is inert while a cold RAW shows its preview", () => {
    act(() => useDevelopUiStore.setState({ rawPreview: "jpeg" }))
    const { container } = render(<AdjustmentPanel compact />)
    const root = container.firstElementChild as HTMLElement
    expect(root.hasAttribute("inert")).toBe(true)
    expect(root.className).toContain("opacity-50")
  })
})
