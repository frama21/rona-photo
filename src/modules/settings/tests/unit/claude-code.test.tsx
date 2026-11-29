/** Settings > MCP (design-system: SettingsDialog). */
import { afterEach, describe, expect, it, vi } from "vitest"
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react"
import { useAppStore } from "@/app/stores"
import { Toaster } from "@/shared/components/ui/toast"
import { mcpConfigSnippet } from "../../components/sections/helpers/claude-code-section.helper"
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

describe("Settings > MCP", () => {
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
    expect(screen.getByRole("tab", { name: "MCP" })).toBeInTheDocument()
    unmount()
    pointer(false)
    render(<SettingsNav />)
    expect(screen.queryByRole("tab", { name: "MCP" })).toBeNull()
    expect(screen.getByRole("tab", { name: "Storage" })).toBeInTheDocument()
  })

  it("shows the config without env at the default port and with RONA_MCP_PORT at another", () => {
    pointer(true)
    render(<ClaudeCodeSection />)
    expect(screen.getByText(/"args"/).textContent).not.toContain("env")
    act(() => useAppStore.getState().mcp.setPort(41999))
    expect(screen.getByText(/"args"/).textContent).toContain('"env": {\n        "RONA_MCP_PORT": "41999"')
  })

  it("copies the config and confirms with a toast", async () => {
    pointer(true)
    const writeText = vi.fn().mockResolvedValue(undefined)
    vi.stubGlobal("navigator", { ...navigator, clipboard: { writeText } })
    render(
      <>
        <ClaudeCodeSection />
        <Toaster />
      </>
    )
    fireEvent.click(screen.getByRole("button", { name: "Copy config" }))
    await screen.findByText("Config copied")
    expect(writeText).toHaveBeenCalledWith(screen.getByText(/"args"/).textContent)
  })

  it("always builds npx from the app's own /mcp, in dev too (no repo path)", () => {
    const prod = JSON.parse(mcpConfigSnippet({ origin: "https://rona.example" }, 41173, 41173))
    expect(prod.mcpServers.rona).toEqual({
      command: "npx",
      args: ["-y", "https://rona.example/mcp"]
    })
    const dev = JSON.parse(mcpConfigSnippet({ origin: "http://localhost:5173" }, 5000, 41173))
    expect(dev.mcpServers.rona).toEqual({
      command: "npx",
      args: ["-y", "http://localhost:5173/mcp"],
      env: { RONA_MCP_PORT: "5000" }
    })
  })
})
