import type { McpBridgeStatus } from "@/app/stores"
import type { MessageKey } from "@/shared/i18n"

/** The wording of each bridge status. */
export const MCP_STATUS_KEY: Record<McpBridgeStatus, MessageKey> = {
  off: "settings.claude-code.status-off",
  waiting: "settings.claude-code.status-waiting",
  connected: "settings.claude-code.status-connected",
  "another-tab": "settings.claude-code.status-another-tab"
}

/** The example prompt in step 3: English in both languages, since it is what the person types to the agent. */
export const MCP_EXAMPLE_PROMPT =
  "Apply the Warm preset to the picks and export them as JPEG next to the originals"
