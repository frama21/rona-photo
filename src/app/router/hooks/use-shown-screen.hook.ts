import { useEffect, useRef, useState } from "react"
import { flushSync } from "react-dom"
import type { AppView } from "@/app/stores"
import { canViewTransition, runViewTransition } from "@/shared/helpers/view-transition.helper"
import { PRELOAD_WAIT_MS, VIEW_RANK } from "../constants/view-rank.constant"
import { preloadRoutes } from "../services/route-preload.service"

/**
 * The screen to render. It follows `screen` at once where View Transitions are unavailable or motion is reduced; with
 * them, it lags until the browser has captured the old screen and the next one's chunk is in (at most 300 ms), then
 * swaps inside the transition so the two cross-fade. The store and the URL are not delayed.
 * @param screen - The screen the app is on.
 * @returns The screen to show.
 */
export function useShownScreen(screen: AppView): AppView {
  const [shown, setShown] = useState(screen)
  const animate = canViewTransition()
  // Rapid Back/Forward: whichever transition finishes last must land on the screen the app is on now.
  const latest = useRef(screen)
  latest.current = screen

  useEffect(() => {
    if (shown === screen) return
    if (!animate) {
      setShown(screen)
      return
    }
    runViewTransition(
      async () => {
        await Promise.race([preloadRoutes(), new Promise(r => setTimeout(r, PRELOAD_WAIT_MS))])
        flushSync(() => setShown(latest.current))
      },
      VIEW_RANK[screen] > VIEW_RANK[shown] ? "forward" : "back"
    )
  }, [screen, shown, animate])

  return animate ? shown : screen
}
