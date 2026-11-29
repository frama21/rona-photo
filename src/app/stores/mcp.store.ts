import { MCP_BRIDGE_PORTS } from "@/shared/entities/mcp-bridge"
import type { SliceCreator } from "./types/slice.types"
import type { McpSlice } from "./types/stores.types"

/**
 * The MCP slice: the opt-in switch, the bridge port, and the connection status shown in Settings > Claude Code.
 * @param set - Zustand (immer) state setter.
 * @returns The MCP slice.
 */
export const createMcpSlice: SliceCreator<McpSlice> = set => ({
  enabled: false,
  port: MCP_BRIDGE_PORTS["rona-photo"],
  status: "off",

  setEnabled: on =>
    set(s => {
      s.mcp.enabled = on
      s.mcp.status = on ? "waiting" : "off"
    }),

  setPort: port =>
    set(s => {
      s.mcp.port = Math.min(65_535, Math.max(1024, Math.round(port)))
    }),

  setStatus: status =>
    set(s => {
      s.mcp.status = status
    })
})
