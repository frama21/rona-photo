import { useEffect, useRef, useState } from "react"
import { flushSync } from "react-dom"
import type { AppView } from "@/app/stores"
import { canViewTransition, runViewTransition } from "@/shared/services/view-transition.service"
import { VIEW_RANK } from "../constants/view-rank.constants"
import { preloadRoutes, routesLoaded } from "../services/route-preload.service"

/**
 * The screen to render. It follows `screen` at once where View Transitions are unavailable, motion is reduced, or the
 * next screen's code is not loaded yet (the swap would suspend inside the transition and flash a loader; it is then
 * fetched so the next change can animate). Otherwise it swaps inside a View Transition so the two screens cross-fade.
 * The store and the URL are never delayed.
 * @param screen - The screen the app is on.
 * @returns The screen to show.
 */
export function useShownScreen(screen: AppView): AppView {
  const [shown, setShown] = useState(screen)
  const animate = canViewTransition() && routesLoaded()
  // Rapid Back/Forward: whichever swap runs last must land on the screen the app is on now.
  const latest = useRef(screen)
  latest.current = screen

  useEffect(() => {
    if (shown === screen) return
    if (!animate) {
      void preloadRoutes()
      setShown(screen)
      return
    }
    runViewTransition(
      () => flushSync(() => setShown(latest.current)),
      VIEW_RANK[screen] > VIEW_RANK[shown] ? "forward" : "back",
      shown
    )
  }, [screen, shown, animate])

  return animate ? shown : screen
}
