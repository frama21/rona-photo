import { useSyncExternalStore } from "react"
import { FINE_POINTER_QUERY } from "../constants/pointer.constants"
import { subscribeFinePointer } from "../helpers/pointer.helpers"

/**
 * Whether the main pointer is fine (a mouse or trackpad). Claude Code controls RONA from a computer, so its Settings
 * section does not show on a phone or a touch tablet.
 * @returns True on a device with a fine pointer.
 */
export function useFinePointer(): boolean {
  return useSyncExternalStore(
    subscribeFinePointer,
    () => window.matchMedia(FINE_POINTER_QUERY).matches,
    () => true
  )
}
