// Human confirmation for destructive actions, through MCP elicitation (Mcp.mdx, "Konfirmasi dan dry-run").
// A client without elicitation, or an answer that is not a clear yes (decline, cancel), means DENIED: there is no
// parameter that skips this.
import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js"
import { BridgeError } from "./bridge.ts"

/**
 * Asks the person behind the client a yes/no question.
 * @param server - The low-level MCP server (it holds the client's capabilities and sends the request).
 * @param message - The question, with counts and destination ("Reset edits on 12 photos?").
 * @returns Resolves when the person said yes; throws `DENIED` otherwise.
 */
export async function confirm(server: McpServer["server"], message: string): Promise<void> {
  if (!server.getClientCapabilities()?.elicitation)
    throw new BridgeError("DENIED", `${message} This needs your confirmation, and this client cannot ask for it.`)
  try {
    const r = await server.elicitInput({
      message,
      requestedSchema: {
        type: "object",
        properties: { confirm: { type: "boolean", title: "Confirm", description: message } },
        required: ["confirm"]
      }
    })
    if (r.action === "accept" && r.content?.confirm === true) return
  } catch {
    // an elicitation that failed is not a yes
  }
  throw new BridgeError("DENIED", "Not confirmed, so nothing was changed")
}
