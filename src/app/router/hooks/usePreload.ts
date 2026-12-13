import { useEffect } from "react"
import { warmRoutesWhenIdle, watchPreloadIntent } from "../services/route-preload.service"

/** Warms the project screens while Welcome is idle and preloads on hover/focus of `data-preload` elements. */
export function usePreload(): void {
  useEffect(() => {
    const stopIdle = warmRoutesWhenIdle()
    const stopIntent = watchPreloadIntent()
    return () => {
      stopIdle()
      stopIntent()
    }
  }, [])
}
