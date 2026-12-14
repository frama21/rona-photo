import type { McpBridgeStatus } from "@/app/stores"
import type { MessageKey } from "@/shared/i18n"
import type { McpAgentGroup } from "../types"

/** The wording of each bridge status. */
export const MCP_STATUS_KEY: Record<McpBridgeStatus, MessageKey> = {
  off: "settings.mcp.status-off",
  waiting: "settings.mcp.status-waiting",
  connected: "settings.mcp.status-connected",
  "another-tab": "settings.mcp.status-another-tab"
}

/** The example prompt in step 3: English in both languages, since it is what the person types to the agent. */
export const MCP_EXAMPLE_PROMPT =
  "Apply the Warm preset to the picks and export them as JPEG next to the originals"

/** "Where to put it in your agent", one section per config format, in the design system's order. */
export const MCP_AGENT_GROUPS: readonly McpAgentGroup[] = [
  {
    id: "mcp-servers",
    format: "mcp-servers",
    summary: "mcpServers",
    agents: [
      { name: "Claude Code", howKey: "settings.mcp.agent-claude-code" },
      { name: "Claude Desktop", howKey: "settings.mcp.agent-claude-desktop" },
      { name: "Cursor", howKey: "settings.mcp.agent-cursor" },
      { name: "Windsurf", howKey: "settings.mcp.agent-windsurf" },
      { name: "Gemini CLI", howKey: "settings.mcp.agent-gemini-cli" }
    ]
  },
  {
    id: "vscode",
    format: "vscode",
    summary: ".vscode/mcp.json",
    agents: [{ name: "VS Code", howKey: "settings.mcp.agent-vscode" }]
  },
  {
    id: "codex",
    format: "codex",
    summary: "~/.codex/config.toml",
    agents: [{ name: "Codex CLI", howKey: "settings.mcp.agent-codex" }]
  }
]
