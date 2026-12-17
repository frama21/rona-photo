/** The Settings dialog: header, section tabs (keyboard, phone layout), the pane of each section, and the modal page. */
import { afterEach, beforeEach, describe, expect, it, vi } from "bun:test"
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react"
import { mockModule } from "@/test/mock-module"
import { stubGlobal, unstubAllGlobals } from "@/test/globals"
import { useAppStore, type SettingsSection } from "@/app/stores"

await mockModule("@/core/render", () => ({ detectWebGPU: async () => false }))
await mockModule("@/shared/services/catalog", () => ({ getRecentProjects: async () => [] }))

const { SettingsContent, SettingsNav } = await import("../../../components")
const { SettingsDialog } = await import("../../../pages/SettingsPage")

/** Makes `matchMedia("(pointer: fine)")` answer: the desktop layout (true) or the phone layout (false). */
function pointer(fine: boolean) {
  stubGlobal("matchMedia", (q: string) => ({
    matches: q.includes("fine") ? fine : false,
    addEventListener() {},
    removeEventListener() {}
  }))
}

const section = () => useAppStore.getState().ui.settingsSection
const tabs = () => screen.getAllByRole("tab").map(t => t.textContent)

beforeEach(() => useAppStore.setState(useAppStore.getInitialState(), true))
afterEach(() => {
  cleanup()
  unstubAllGlobals()
})

describe("SettingsNav", () => {
  it("lists every section on a desktop, with only the selected tab in the Tab order", () => {
    pointer(true)
    render(<SettingsNav />)
    expect(tabs()).toEqual(["About", "Appearance", "Shortcuts", "Performance", "Storage", "MCP", "Changelog"])
    expect(screen.getByRole("tab", { name: "About" }).getAttribute("aria-selected")).toBe("true")
    expect(screen.getByRole("tab", { name: "About" }).getAttribute("tabindex")).toBe("0")
    expect(screen.getByRole("tab", { name: "Storage" }).getAttribute("tabindex")).toBe("-1")
    fireEvent.click(screen.getByRole("tab", { name: "Storage" }))
    expect(section()).toBe("storage")
  })

  it("moves between sections with the arrow keys, wrapping at both ends, and moves focus with them", () => {
    pointer(true)
    render(<SettingsNav />)
    const list = screen.getByRole("tablist", { name: "Settings sections" })
    fireEvent.keyDown(list, { key: "ArrowDown" })
    expect(section()).toBe("appearance")
    expect(document.activeElement?.textContent).toBe("Appearance")
    fireEvent.keyDown(list, { key: "ArrowRight" })
    expect(section()).toBe("shortcuts")
    fireEvent.keyDown(list, { key: "ArrowUp" })
    fireEvent.keyDown(list, { key: "ArrowLeft" })
    expect(section()).toBe("about")
    fireEvent.keyDown(list, { key: "ArrowUp" }) // wraps to the last
    expect(section()).toBe("changelog")
    fireEvent.keyDown(list, { key: "ArrowDown" }) // and back to the first
    expect(section()).toBe("about")
  })

  it("jumps to the ends with Home and End and ignores other keys", () => {
    pointer(true)
    render(<SettingsNav />)
    const list = screen.getByRole("tablist")
    fireEvent.keyDown(list, { key: "End" })
    expect(section()).toBe("changelog")
    fireEvent.keyDown(list, { key: "Home" })
    expect(section()).toBe("about")
    fireEvent.keyDown(list, { key: "End" })
    const handled = fireEvent.keyDown(list, { key: "a" })
    expect(handled).toBe(true) // not prevented
    expect(section()).toBe("changelog")
  })

  it("scrolls the selected tab into view when the section changes", () => {
    pointer(true)
    const scrollIntoView = vi.fn()
    const saved = Element.prototype.scrollIntoView
    Element.prototype.scrollIntoView = scrollIntoView
    try {
      render(<SettingsNav />)
      scrollIntoView.mockClear()
      act(() => useAppStore.getState().ui.setSettingsSection("storage"))
      expect(scrollIntoView).toHaveBeenCalledWith({ inline: "nearest", block: "nearest" })
    } finally {
      Element.prototype.scrollIntoView = saved
    }
  })

  it("on a phone hides Shortcuts and MCP, and shows About for a hidden section", () => {
    pointer(false)
    useAppStore.getState().ui.setSettingsSection("mcp")
    render(<SettingsNav />)
    expect(tabs()).toEqual(["About", "Appearance", "Performance", "Storage", "Changelog"])
    expect(screen.getByRole("tab", { name: "About" }).getAttribute("aria-selected")).toBe("true")
    fireEvent.keyDown(screen.getByRole("tablist"), { key: "ArrowDown" }) // from About, not from the hidden MCP
    expect(section()).toBe("appearance")
  })
})

describe("SettingsContent", () => {
  /**
   * Renders the pane for a section.
   * @param id - The section to open.
   */
  const open = (id: SettingsSection) => {
    act(() => useAppStore.getState().ui.setSettingsSection(id))
    return render(<SettingsContent />)
  }

  it("shows About by default, labelled by its tab", () => {
    pointer(true)
    open("about")
    const panel = screen.getByRole("tabpanel")
    expect(panel.getAttribute("aria-labelledby")).toBe("settings-tab-about")
    expect(panel.className).toContain("overflow-y-auto")
    expect(screen.getByRole("button", { name: "Copy diagnostic info" })).toBeInTheDocument()
  })

  it("shows the Appearance, Performance, Storage and MCP panes", async () => {
    pointer(true)
    const { unmount } = open("appearance")
    expect(screen.getByText("Accent color")).toBeInTheDocument()
    unmount()
    const performance = open("performance")
    expect(screen.getByText("Preview resolution")).toBeInTheDocument()
    performance.unmount()
    const storage = open("storage")
    expect(screen.getByText("Storage backend")).toBeInTheDocument()
    await act(async () => void (await Promise.resolve()))
    storage.unmount()
    open("mcp")
    expect(screen.getByRole("switch", { name: /Allow AI agents to control RONA/ })).toBeInTheDocument()
  })

  it("shows the shortcut list in the Shortcuts pane on a desktop", () => {
    pointer(true)
    open("shortcuts")
    expect(screen.getByRole("tabpanel").getAttribute("aria-labelledby")).toBe("settings-tab-shortcuts")
    expect(screen.getByRole("tabpanel").textContent?.length).toBeGreaterThan(0)
    expect(screen.queryByRole("button", { name: "Copy diagnostic info" })).toBeNull()
  })

  it("loads the Changelog pane lazily and lets it own the scrolling", async () => {
    pointer(true)
    open("changelog")
    expect(screen.getByRole("tabpanel").className).toContain("overflow-hidden")
    expect(await screen.findByRole("region", { name: "Release notes" })).toBeInTheDocument()
  })

  it("on a phone shows About instead of Shortcuts or MCP", () => {
    pointer(false)
    open("mcp")
    expect(screen.getByRole("tabpanel").getAttribute("aria-labelledby")).toBe("settings-tab-about")
    expect(screen.getByRole("button", { name: "Copy diagnostic info" })).toBeInTheDocument()
    expect(screen.queryByRole("switch", { name: /Allow AI agents/ })).toBeNull()
  })
})

describe("SettingsDialog", () => {
  it("opens as a titled dialog with the section tabs and pane, and closes with Escape", async () => {
    pointer(true)
    render(<SettingsDialog />)
    expect(screen.queryByRole("dialog")).toBeNull()
    act(() => useAppStore.getState().ui.openModal("settings", { section: "storage" }))
    const dialog = await screen.findByRole("dialog", { name: "Settings" })
    expect(dialog.textContent).toContain("Application settings and preferences")
    expect(screen.getByRole("tab", { name: "Storage" }).getAttribute("aria-selected")).toBe("true")
    expect(screen.getByRole("tabpanel").getAttribute("aria-labelledby")).toBe("settings-tab-storage")
    fireEvent.keyDown(dialog, { key: "Escape" })
    await act(async () => void (await new Promise(r => setTimeout(r, 0))))
    expect(useAppStore.getState().ui.settingsOpen).toBe(false)
  })
})
