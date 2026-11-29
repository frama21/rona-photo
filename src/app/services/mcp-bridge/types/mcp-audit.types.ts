export interface McpAuditEntry {
  tool: string
  params: Record<string, unknown>
  ok: boolean
  /** One line of what happened (ok) or the error code and message. */
  text: string
}
