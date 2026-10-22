import { useEffect } from "react"
import { applyScreenChange } from "./services/screen-change.service"

/**
 * Renders nothing; each time it mounts (a screen is shown) it updates the tab title and, on a screen change, announces
 * the screen and moves focus into it (WCAG 2.4.2, 4.1.3). Mount it once per screen, inside that screen's tree.
 * @returns Nothing.
 */
export function ScreenChange(): null {
  useEffect(() => {
    applyScreenChange()
  }, [])
  return null
}
