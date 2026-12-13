import { useEffect } from "react"
import { on } from "@/shared/events"
import { useLibraryUiStore } from "../stores/library-ui.store"

/**
 * Browser Back closes the open mobile catalog drawer first (route-sync asks with the `back` event).
 */
export function useCloseDrawerOnBack(): void {
  useEffect(
    () =>
      on("back", () => {
        const ui = useLibraryUiStore.getState()
        if (!ui.mobileSidebarOpen) return false
        ui.setMobileSidebarOpen(false)
        return true
      }),
    []
  )
}
