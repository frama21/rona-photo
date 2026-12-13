import { useEffect } from "react"
import { on } from "@/shared/events"
import { useDevelopUiStore } from "../stores/develop-ui.store"

/**
 * Browser Back closes the open mobile bottom sheet first (route-sync asks with the `back` event).
 */
export function useCloseSheetOnBack(): void {
  useEffect(
    () =>
      on("back", () => {
        const ui = useDevelopUiStore.getState()
        if (ui.mobileBottomSheet === "none") return false
        ui.setMobileBottomSheet("none")
        return true
      }),
    []
  )
}
