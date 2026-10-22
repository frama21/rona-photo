import { useEffect } from "react"
import { canPrefetch, whenIdle } from "@/shared/helpers/prefetch.helper"

/**
 * Once Develop is idle, fetches the chunks behind the panels that load on first open (Presets, LUT, Profile, AI), so
 * opening one shows it at once instead of a skeleton. Skipped on Data Saver and low-end devices.
 */
export function useWarmPanels(): void {
  useEffect(() => {
    if (!canPrefetch()) return
    return whenIdle(() => {
      void import("@/modules/develop/components/presets")
      void import("@/modules/develop/components/ai-enhance")
    }, 4000)
  }, [])
}
