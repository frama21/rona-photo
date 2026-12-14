import type { McpBridgeStatus } from "@/app/stores"
import type { McpConfigFormat } from "../types"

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
 * The server entry every format shares: `npx` runs the package the app serves at `/mcp` (dev server and production
 * alike), and `RONA_MCP_PORT` is added only when the port is not the default.
 * @param source - The app's address.
 * @param port - The port set in Settings.
 * @param defaultPort - The app's default port.
 * @returns The command, its arguments and the optional environment.
 */
function serverEntry(source: { origin: string }, port: number, defaultPort: number) {
  return {
    command: "npx",
    args: ["-y", `${source.origin}/mcp`],
    env: port === defaultPort ? undefined : { RONA_MCP_PORT: String(port) }
  }
}

/**
 * The config for an agent, in the format it reads.
 * @param format - `mcp-servers` (Claude Code, Cursor and most others), `vscode` (`.vscode/mcp.json`) or `codex` (TOML).
 * @param source - The app's address.
 * @param port - The port set in Settings.
 * @param defaultPort - The app's default port.
 * @returns The config text: JSON indented by two spaces, or TOML.
 */
export function agentConfigSnippet(
  format: McpConfigFormat,
  source: { origin: string },
  port: number,
  defaultPort: number
): string {
  const { command, args, env } = serverEntry(source, port, defaultPort)
  if (format === "codex") {
    const list = args.map(a => JSON.stringify(a)).join(", ")
    const lines = ["[mcp_servers.rona]", `command = ${JSON.stringify(command)}`, `args = [${list}]`]
    if (env) lines.push(`env = { RONA_MCP_PORT = ${JSON.stringify(env.RONA_MCP_PORT)} }`)
    return lines.join("\n")
  }
  const server = format === "vscode" ? { type: "stdio", command, args, env } : { command, args, env }
  const root = format === "vscode" ? { servers: { rona: server } } : { mcpServers: { rona: server } }
  return JSON.stringify(root, null, 2)
}

/**
 * The `mcpServers` config for this app (the main block of Settings > MCP).
 * @param source - The app's address: it serves the MCP package at `/mcp` (dev server and production alike).
 * @param port - The port set in Settings.
 * @param defaultPort - The app's default port.
 * @returns The JSON text, indented by two spaces.
 */
export function mcpConfigSnippet(source: { origin: string }, port: number, defaultPort: number): string {
  return agentConfigSnippet("mcp-servers", source, port, defaultPort)
}
