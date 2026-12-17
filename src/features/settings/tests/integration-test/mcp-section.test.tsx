/** Settings > MCP (design-system: SettingsDialog). */
import { afterEach, describe, expect, it, vi } from "bun:test"
import { stubGlobal, unstubAllGlobals } from "@/test/globals"
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react"
import { useAppStore } from "@/app/stores"
import { Toaster } from "@/shared/components/ui/Toast"
import { agentConfigSnippet, mcpConfigSnippet } from "../../components/sections/helpers"
import { McpSection } from "../../components/sections"
import { SettingsNav } from "../../components"

/** Makes `matchMedia("(pointer: fine)")` answer. */
function pointer(fine: boolean) {
  stubGlobal("matchMedia", (q: string) => ({
    matches: q.includes("fine") ? fine : false,
    addEventListener() {},
    removeEventListener() {}
  }))
}

afterEach(() => {
  cleanup()
  unstubAllGlobals()
  useAppStore.setState(useAppStore.getInitialState(), true)
})

describe("Settings > MCP", () => {
  it("is off by default; the switch turns it on, the status follows, the port is kept in range", () => {
    pointer(true)
    render(<McpSection />)
    const sw = screen.getByRole("switch", { name: /Allow AI agents to control RONA/ })
    expect(sw).not.toBeChecked()
    expect(screen.getByTestId("mcp-status")).toHaveTextContent("Off")
    fireEvent.click(sw)
    expect(useAppStore.getState().mcp.enabled).toBe(true)
    expect(screen.getByTestId("mcp-status")).toHaveTextContent("Waiting for an AI agent")
    act(() => useAppStore.getState().mcp.setStatus("connected"))
    expect(screen.getByTestId("mcp-status")).toHaveTextContent("Connected")
    act(() => useAppStore.getState().mcp.setStatus("another-tab"))
    expect(screen.getByTestId("mcp-status")).toHaveTextContent("Another tab is connected")
    useAppStore.getState().mcp.setPort(80)
    expect(useAppStore.getState().mcp.port).toBe(1024)
    useAppStore.getState().mcp.setPort(41173)
    expect(screen.getByRole("spinbutton", { name: "Port" })).toBeInTheDocument()
  })

  it("MCP and Shortcuts are in the section list in the desktop layout and hidden in the phone layout", () => {
    pointer(true)
    const { unmount } = render(<SettingsNav />)
    expect(screen.getByRole("tab", { name: "MCP" })).toBeInTheDocument()
    unmount()
    pointer(false)
    render(<SettingsNav />)
    expect(screen.queryByRole("tab", { name: "MCP" })).toBeNull()
    // The phone layout has no Shortcuts either (user 2026-12-14).
    expect(screen.queryByRole("tab", { name: "Shortcuts" })).toBeNull()
    expect(screen.getByRole("tab", { name: "Storage" })).toBeInTheDocument()
  })

  it("shows the config without env at the default port and with RONA_MCP_PORT at another", () => {
    pointer(true)
    render(<McpSection />)
    expect(screen.getByText(/"args"/).textContent).not.toContain("env")
    act(() => useAppStore.getState().mcp.setPort(41999))
    expect(screen.getByText(/"args"/).textContent).toContain('"env": {\n        "RONA_MCP_PORT": "41999"')
  })

  it("copies the config and confirms with a toast", async () => {
    pointer(true)
    const writeText = vi.fn().mockResolvedValue(undefined)
    stubGlobal("navigator", { ...navigator, clipboard: { writeText } })
    render(
      <>
        <McpSection />
        <Toaster />
      </>
    )
    // No standalone block in step 1: the open mcpServers section holds the only config shown at first.
    expect(screen.queryByRole("button", { name: "Copy config" })).toBeNull()
    fireEvent.click(screen.getByRole("button", { name: /^Copy config for Claude Code/ }))
    await screen.findByText("Config copied")
    expect(writeText).toHaveBeenCalledWith(screen.getAllByText(/"args"/)[0]?.textContent)
  })

  it("keeps a typed port in range on blur or Enter and ignores anything else", () => {
    pointer(true)
    render(<McpSection />)
    const field = () => screen.getByRole<HTMLInputElement>("spinbutton", { name: "Port" })
    fireEvent.change(field(), { target: { value: "42000" } })
    fireEvent.blur(field())
    expect(useAppStore.getState().mcp.port).toBe(42000)
    fireEvent.change(field(), { target: { value: "43000" } })
    fireEvent.keyDown(field(), { key: "Enter" })
    expect(useAppStore.getState().mcp.port).toBe(43000)
    fireEvent.change(field(), { target: { value: "44000" } })
    fireEvent.keyDown(field(), { key: "a" }) // another key does not commit
    expect(useAppStore.getState().mcp.port).toBe(43000)
    for (const bad of ["80", "70000", "4100.5", "abc"]) {
      fireEvent.change(field(), { target: { value: bad } })
      fireEvent.blur(field())
      expect(useAppStore.getState().mcp.port).toBe(43000)
    }
  })

  it("tells the person to copy by hand when the clipboard refuses", async () => {
    pointer(true)
    const writeText = vi.fn().mockRejectedValue(new Error("denied"))
    stubGlobal("navigator", { ...navigator, clipboard: { writeText } })
    render(
      <>
        <McpSection />
        <Toaster />
      </>
    )
    fireEvent.click(screen.getByRole("button", { name: /^Copy config for Claude Code/ }))
    expect(await screen.findByText("Could not copy. Select the text and copy it manually.")).toBeTruthy()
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

  it("groups agents by config format, the first open; a section shows each agent's how and its own copyable config", async () => {
    pointer(true)
    const writeText = vi.fn().mockResolvedValue(undefined)
    stubGlobal("navigator", { ...navigator, clipboard: { writeText } })
    render(
      <>
        <McpSection />
        <Toaster />
      </>
    )
    const shared = "Claude Code, Claude Desktop, Cursor, Windsurf, Gemini CLI"
    expect(screen.getByRole("button", { name: new RegExp(`^${shared}`) })).toHaveAttribute("aria-expanded", "true")
    for (const name of ["VS Code", "Codex CLI"]) {
      expect(screen.getByRole("button", { name: new RegExp(`^${name}`) })).toHaveAttribute(
        "aria-expanded",
        "false"
      )
    }
    expect(screen.getByRole("button", { name: new RegExp(`^${shared}`) })).toHaveTextContent(/mcpServers$/)
    expect(screen.getByText("~/.codex/config.toml")).toBeInTheDocument()

    const copyShared = await screen.findByRole("button", { name: `Copy config for ${shared}` })
    expect(screen.getAllByRole("listitem").map(item => item.textContent?.split(":")[0])).toEqual(
      expect.arrayContaining(["Claude Code", "Claude Desktop", "Cursor", "Windsurf", "Gemini CLI"])
    )
    fireEvent.click(copyShared)
    await screen.findByText("Config copied")
    expect(writeText).toHaveBeenLastCalledWith(expect.stringContaining('"mcpServers"'))

    fireEvent.click(screen.getByRole("button", { name: /^Codex CLI/ }))
    fireEvent.click(await screen.findByRole("button", { name: "Copy config for Codex CLI" }))
    await waitFor(() => expect(writeText).toHaveBeenLastCalledWith(expect.stringContaining("[mcp_servers.rona]")))
  })

  it("writes each agent's format: VS Code servers with stdio, Codex TOML, the port env in both", () => {
    const at = { origin: "http://localhost:5173" }
    expect(JSON.parse(agentConfigSnippet("vscode", at, 41173, 41173))).toEqual({
      servers: { rona: { type: "stdio", command: "npx", args: ["-y", "http://localhost:5173/mcp"] } }
    })
    expect(JSON.parse(agentConfigSnippet("vscode", at, 5000, 41173)).servers.rona.env).toEqual({
      RONA_MCP_PORT: "5000"
    })
    expect(agentConfigSnippet("codex", at, 41173, 41173)).toBe(
      '[mcp_servers.rona]\ncommand = "npx"\nargs = ["-y", "http://localhost:5173/mcp"]'
    )
    expect(agentConfigSnippet("codex", at, 5000, 41173)).toContain('env = { RONA_MCP_PORT = "5000" }')
    expect(agentConfigSnippet("mcp-servers", at, 41173, 41173)).toBe(mcpConfigSnippet(at, 41173, 41173))
  })
})
