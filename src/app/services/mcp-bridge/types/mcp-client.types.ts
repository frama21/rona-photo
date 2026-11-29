import type { McpErrorCode } from "@/shared/entities/mcp-bridge"

/** What a tool handler gets from the bridge. */
export interface McpToolContext {
  /** Reports progress (0..1) of a long call; the server resets its timeout. */
  progress: (fraction: number, message?: string) => void
}

/** What a tool handler returns: the data for the caller and one line for the audit log. */
export interface McpToolOutcome {
  data: Record<string, unknown>
  summary: string
}

export type McpToolHandler = (params: Record<string, unknown>, ctx: McpToolContext) => Promise<McpToolOutcome>

export interface McpToolFailure {
  code: McpErrorCode
  message: string
}
