/**
 * Live histogram of the Develop preview, outside React state. It updates several times a second while editing; kept in
 * the page's state it re-rendered the whole Develop tree each time, so only `useHistogram` subscribers see it now.
 */
import type { HistogramData } from "@/core/render/types/histogram.types"

let current: HistogramData | null = null
const listeners = new Set<() => void>()

/**
 * Publishes a new histogram to subscribers (the render loop writes it outside React).
 * @param next - The histogram, or null.
 */
export function setHistogram(next: HistogramData | null): void {
  if (next === current) return
  current = next
  listeners.forEach(l => l())
}

/**
 * Subscribes to histogram changes (for useSyncExternalStore).
 * @param listener - Called on every change.
 * @returns The unsubscribe function.
 */
export function subscribeHistogram(listener: () => void): () => void {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

/**
 * The latest histogram.
 * @returns The histogram, or null.
 */
export function getHistogram(): HistogramData | null {
  return current
}
