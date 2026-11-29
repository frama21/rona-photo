/** Settings > Claude Code (design-system: SettingsDialog). */
import { afterEach, describe, expect, it, vi } from "vitest"
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react"
import { useAppStore } from "@/app/stores"
import { ClaudeCodeSection } from "../../components/sections/ClaudeCodeSection"
import { SettingsNav } from "../../components/SettingsNav"

/** Makes `matchMedia("(pointer: fine)")` answer. */
function pointer(fine: boolean) {
  vi.stubGlobal("matchMedia", (q: string) => ({
    matches: q.includes("fine") ? fine : false,
    addEventListener() {},
    removeEventListener() {}
  }))
}

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
  useAppStore.setState(useAppStore.getInitialState(), true)
})

describe("Settings > Claude Code", () => {
  it("is off by default; the switch turns it on, the status follows, the port is kept in range", () => {
    pointer(true)
    render(<ClaudeCodeSection />)
    const sw = screen.getByRole("switch", { name: /Allow Claude Code to control RONA/ })
    expect(sw).not.toBeChecked()
    expect(screen.getByTestId("claude-code-status")).toHaveTextContent("Off")
    fireEvent.click(sw)
    expect(useAppStore.getState().mcp.enabled).toBe(true)
    expect(screen.getByTestId("claude-code-status")).toHaveTextContent("Waiting for Claude Code")
    act(() => useAppStore.getState().mcp.setStatus("connected"))
    expect(screen.getByTestId("claude-code-status")).toHaveTextContent("Connected")
    act(() => useAppStore.getState().mcp.setStatus("another-tab"))
    expect(screen.getByTestId("claude-code-status")).toHaveTextContent("Another tab is connected")
    useAppStore.getState().mcp.setPort(80)
    expect(useAppStore.getState().mcp.port).toBe(1024)
    useAppStore.getState().mcp.setPort(41173)
    expect(screen.getByRole("spinbutton", { name: "Port" })).toBeInTheDocument()
  })

  it("is in the section list with a fine pointer and hidden without one", () => {
    pointer(true)
    const { unmount } = render(<SettingsNav />)
    expect(screen.getByRole("tab", { name: "Claude Code" })).toBeInTheDocument()
    unmount()
    pointer(false)
    render(<SettingsNav />)
    expect(screen.queryByRole("tab", { name: "Claude Code" })).toBeNull()
    expect(screen.getByRole("tab", { name: "Storage" })).toBeInTheDocument()
  })
})
