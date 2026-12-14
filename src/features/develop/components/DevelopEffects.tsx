import { DESKTOP_QUERY } from "@/app/config"
import { useAppStore } from "@/app/stores"
import { useEdgeSwipe } from "@/shared/hooks"
import {
  useDevelopShortcuts,
  useEditorEvents,
  useFollowActiveImage,
  usePrefetchNeighbours,
  useWarmPanels
} from "../hooks"

/** Develop's wiring, no UI: opens the active photo, follows catalog changes, takes the editor shortcuts and the edge swipe. */
export function DevelopEffects() {
  // Edge swipe from the left opens the sidebar drawer on mobile (UID §8.4).
  useEdgeSwipe(() => {
    if (window.matchMedia(DESKTOP_QUERY).matches) return
    const { ui } = useAppStore.getState()
    if (!ui.sidebarOpen) ui.toggleSidebar()
  })
  useFollowActiveImage()
  usePrefetchNeighbours()
  useWarmPanels()
  useEditorEvents()
  useDevelopShortcuts()
  return null
}
