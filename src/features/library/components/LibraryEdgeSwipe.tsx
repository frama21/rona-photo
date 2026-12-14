import { DESKTOP_QUERY } from "@/app/config"
import { useEdgeSwipe } from "@/shared/hooks"
import { useLibraryUiStore } from "../stores"

/** Edge swipe from the left opens the catalog drawer on mobile (UID §8.4). Renders nothing. */
export function LibraryEdgeSwipe() {
  useEdgeSwipe(() => {
    if (window.matchMedia(DESKTOP_QUERY).matches) return
    useLibraryUiStore.getState().setMobileSidebarOpen(true)
  })
  return null
}
