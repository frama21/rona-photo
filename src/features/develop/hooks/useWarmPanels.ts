import { useEffect } from "react"
import { canPrefetch, whenIdle } from "@/shared/helpers/prefetch.helpers"

/**
 * Once Develop is idle, fetches the chunks behind the panels that load on first open (Presets, LUT, Profile, AI), so
 * opening one shows it at once instead of a skeleton. Skipped on Data Saver and low-end devices.
 */
export function useWarmPanels(): void {
  useEffect(() => {
    if (!canPrefetch()) return
    return whenIdle(() => {
      void import("@/features/develop/components/presets")
      void import("@/features/develop/components/ai-enhance")
    }, 4000)
  }, [])
}
