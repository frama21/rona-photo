/**
 * Live histogram of the Develop preview, outside React state. It updates several times a second while editing; kept in
 * the page's state it re-rendered the whole Develop tree each time, so only `useHistogram` subscribers see it now.
 */
import { useSyncExternalStore } from "react"
import type { HistogramData } from "@engine/render/histogram"

let current: HistogramData | null = null
const listeners = new Set<() => void>()

export function setHistogram(next: HistogramData | null): void {
  if (next === current) return
  current = next
  listeners.forEach(l => l())
}

export function useHistogram(): HistogramData | null {
  return useSyncExternalStore(
    l => {
      listeners.add(l)
      return () => listeners.delete(l)
    },
    () => current
  )
}
