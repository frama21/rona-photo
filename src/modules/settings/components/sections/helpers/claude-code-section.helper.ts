import type { McpBridgeStatus } from "@/app/stores"

/**
 * The text colour of a bridge status: green when connected, amber for a second tab, plain otherwise.
 * @param status - The bridge status.
 * @returns A Tailwind class.
 */
export function statusTone(status: McpBridgeStatus): string {
  if (status === "connected") return "text-status-success"
  return status === "another-tab" ? "text-status-warning" : "text-foreground"
}

/**
 * The `.mcp.json` snippet for this app; `RONA_MCP_PORT` is added only when the port is not the default.
 * @param source - The app's address: it serves the MCP package at `/mcp` (dev server and production alike).
 * @param port - The port set in Settings.
 * @param defaultPort - The app's default port.
 * @returns The JSON text, indented by two spaces.
 */
export function mcpConfigSnippet(source: { origin: string }, port: number, defaultPort: number): string {
  const server: Record<string, unknown> = { command: "npx", args: ["-y", `${source.origin}/mcp`] }
  if (port !== defaultPort) server.env = { RONA_MCP_PORT: String(port) }
  return JSON.stringify({ mcpServers: { rona: server } }, null, 2)
}
