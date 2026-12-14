import { useSyncExternalStore } from "react"
import { FINE_POINTER_QUERY } from "../constants"
import { subscribeFinePointer } from "../helpers"

/**
 * Whether Settings shows in the desktop layout (1024 px or wider, with a mouse or trackpad). The phone layout has no
 * Shortcuts (no keyboard) and no MCP (an AI agent controls RONA from a computer); design guide SettingsDialog.
 * @returns True in the desktop layout.
 */
export function useFinePointer(): boolean {
  return useSyncExternalStore(
    subscribeFinePointer,
    () => window.matchMedia(FINE_POINTER_QUERY).matches,
    () => true
  )
}
