/**
 * Starts the Claude Code bridge when the user turns it on (Settings > Claude Code). The bridge code is a separate chunk
 * that loads on the first "on"; while the switch is off nothing is loaded and nothing connects (SRS-NFR-011, ADR-0050).
 */
import { useAppStore } from "@/app/stores"

/** Follows the `mcp` settings of the store: connect, reconnect on a new port, or disconnect. */
export function startMcpBridge(): void {
  let loaded = false
  /** Brings the bridge in line with the settings (loading it only when it is on). */
  const apply = (): void => {
    if (!useAppStore.getState().mcp.enabled && !loaded) return
    void import("./mcp-bridge/mcp-bridge.service").then(m => {
      loaded = true
      const now = useAppStore.getState().mcp
      m.syncBridge(now.enabled, now.port)
    })
  }
  useAppStore.subscribe((s, prev) => {
    if (s.mcp.enabled !== prev.mcp.enabled || s.mcp.port !== prev.mcp.port) apply()
  })
  apply()
}
