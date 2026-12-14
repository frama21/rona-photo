import type { MessageKey } from "@/shared/i18n"

/** The shape of an agent's MCP config: the `mcpServers` JSON most agents read, VS Code's `servers`, Codex CLI's TOML. */
export type McpConfigFormat = "mcp-servers" | "vscode" | "codex"

/** One agent in "Where to put it in your agent". */
export interface McpAgent {
  /** The product name, not translated. */
  name: string
  /** How to add the server in that agent; code between backticks. */
  howKey: MessageKey
}

/**
 * One accordion section of "Where to put it in your agent" (design system: SettingsDialog, MCP): every agent that
 * reads the same config shares a section, so the list stays short.
 */
export interface McpAgentGroup {
  /** Stable id, also the accordion item value. */
  id: string
  format: McpConfigFormat
  /** Shown on the right while the section is closed: the format name, or the config file of a one-agent section. */
  summary: string
  agents: readonly McpAgent[]
}
