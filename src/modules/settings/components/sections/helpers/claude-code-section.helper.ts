import type { McpBridgeStatus } from "@/app/stores"

/**
 * The text colour of a bridge status: green when connected, amber for a second tab, plain otherwise.
 * @param status - The bridge status.
 * @returns A Tailwind class.
 */
export function statusTone(status: McpBridgeStatus): string {
  if (status === "connected") return "text-status-success"
  return status === "another-tab" ? "text-status-warning" : "text-foreground"
}
