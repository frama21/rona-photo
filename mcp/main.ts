// Starts the RONA MCP server on stdio. Env: RONA_MCP_PORT (bridge port, default 41173), RONA_MCP_ORIGINS (extra tab
// origins, comma separated, for tests).
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js"
import { MCP_BRIDGE_PORTS } from "../src/shared/entities/mcp-bridge/index.ts"
import { createRonaServer } from "./app.ts"

const port = Number(process.env.RONA_MCP_PORT ?? MCP_BRIDGE_PORTS["rona-photo"])
const extraOrigins = (process.env.RONA_MCP_ORIGINS ?? "")
  .split(",")
  .map(s => s.trim())
  .filter(Boolean)
const { mcp, bridge } = createRonaServer({ port, extraOrigins })
await mcp.connect(new StdioServerTransport())
console.error(`[rona-mcp] ready; bridge on 127.0.0.1:${port}`)
process.on("SIGTERM", () => void bridge.close().then(() => process.exit(0)))
process.stdin.on("close", () => void bridge.close().then(() => process.exit(0)))
