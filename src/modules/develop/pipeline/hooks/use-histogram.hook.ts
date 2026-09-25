import { useSyncExternalStore } from "react"
import type { HistogramData } from "@/core/render/types/histogram.types"
import { getHistogram, subscribeHistogram } from "../services/histogram-signal.service"

/**
 * The latest histogram, re-rendering when it changes.
 * @returns The histogram, or null.
 */
export function useHistogram(): HistogramData | null {
  return useSyncExternalStore(subscribeHistogram, getHistogram)
}
