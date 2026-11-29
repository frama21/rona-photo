import type { McpBridgeStatus } from "@/app/stores"
import type { MessageKey } from "@/shared/i18n"

/** The wording of each bridge status. */
export const MCP_STATUS_KEY: Record<McpBridgeStatus, MessageKey> = {
  off: "settings.claude-code.status-off",
  waiting: "settings.claude-code.status-waiting",
  connected: "settings.claude-code.status-connected",
  "another-tab": "settings.claude-code.status-another-tab"
}
