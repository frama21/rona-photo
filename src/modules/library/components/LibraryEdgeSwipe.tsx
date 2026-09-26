import { DESKTOP_QUERY } from "@/app/config/breakpoints.config"
import { useEdgeSwipe } from "@/shared/hooks/use-edge-swipe.hook"
import { useLibraryUiStore } from "../stores/library-ui.store"

/** Edge swipe from the left opens the catalog drawer on mobile (UID §8.4). Renders nothing. */
export function LibraryEdgeSwipe() {
  useEdgeSwipe(() => {
    if (window.matchMedia(DESKTOP_QUERY).matches) return
    useLibraryUiStore.getState().setMobileSidebarOpen(true)
  })
  return null
}
