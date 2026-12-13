import { DESKTOP_QUERY } from "@/app/config/breakpoints.config"
import { useAppStore } from "@/app/stores"
import { useEdgeSwipe } from "@/shared/hooks/useEdgeSwipe"
import { useDevelopShortcuts } from "../hooks/useDevelopShortcuts"
import { useEditorEvents } from "../hooks/useEditorEvents"
import { useFollowActiveImage } from "../hooks/useFollowActiveImage"
import { useWarmPanels } from "../hooks/useWarmPanels"
import { usePrefetchNeighbours } from "../hooks/usePrefetchNeighbours"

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
