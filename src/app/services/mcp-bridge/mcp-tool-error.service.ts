import type { McpErrorCode } from "@/shared/entities/mcp-bridge"

/** A tool failed in a way the caller should see as a bridge error code. */
export class McpToolError extends Error {
  code: McpErrorCode

  /**
   * @param code - The bridge error code.
   * @param message - What went wrong, in one sentence.
   */
  constructor(code: McpErrorCode, message: string) {
    super(message)
    this.name = "McpToolError"
    this.code = code
  }
}
